package expo.modules.seekfitcutout

import kotlin.math.hypot

/**
 * Turns the model's raw answer (above 0 means "part of it") into distances from the outline, in cells.
 * Where the model is unsure, the raw answer hovers around 0 and would leave see-through patches. This gives a clear yes or no
 * with a soft edge, and removes specks and pinholes.
 */
internal fun tidy(values: FloatArray, from: Int, stride: Int, width: Int, height: Int): FloatArray {
  fun near(n: Int, max: Int) = n.coerceIn(0, max - 1)
  val rows = FloatArray(width * height)
  for (y in 0 until height) for (x in 0 until width) {
    rows[y * width + x] = (values[from + near(y - 1, height) * stride + x] + 2 * values[from + y * stride + x] + values[from + near(y + 1, height) * stride + x]) / 4
  }
  val v = FloatArray(width * height)
  for (y in 0 until height) for (x in 0 until width) {
    v[y * width + x] = (rows[y * width + near(x - 1, width)] + 2 * rows[y * width + x] + rows[y * width + near(x + 1, width)]) / 4
  }
  val d = FloatArray(width * height)
  for (y in 0 until height) for (x in 0 until width) {
    val gx = (v[y * width + near(x + 1, width)] - v[y * width + near(x - 1, width)]) / 2
    val gy = (v[near(y + 1, height) * width + x] - v[near(y - 1, height) * width + x]) / 2
    d[y * width + x] = (v[y * width + x] / maxOf(hypot(gx, gy), 0.25f)).coerceIn(-FAR, FAR)
  }

  val parts = areas(d, width, height, true)
  val largest = parts.maxOfOrNull { it.size } ?: 0
  for (p in parts) if (p.size < largest * 0.02f) for (i in p) d[i] = -FAR
  for (p in areas(d, width, height, false)) if (p.size < largest * 0.004f) for (i in p) d[i] = FAR

  // Only cells at the outline may be half see-through.
  val out = d.copyOf()
  for (y in 0 until height) for (x in 0 until width) {
    val i = y * width + x
    val kept = d[i] > 0
    var edge = false
    for (ny in near(y - 1, height)..near(y + 1, height)) for (nx in near(x - 1, width)..near(x + 1, width)) if ((d[ny * width + nx] > 0) != kept) edge = true
    if (!edge) out[i] = if (kept) FAR else -FAR
  }
  return out
}

private const val FAR = Grid.FAR

/** Connected groups of kept (or left out) cells. */
private fun areas(d: FloatArray, width: Int, height: Int, kept: Boolean): List<IntArray> {
  val seen = BooleanArray(d.size)
  val stack = IntArray(d.size)
  val found = mutableListOf<IntArray>()
  for (start in d.indices) {
    if (seen[start] || (d[start] > 0) != kept) continue
    // The part of the stack that was already handled is the group itself.
    var end = 0
    var next = 0
    stack[end++] = start
    seen[start] = true
    while (next < end) {
      val i = stack[next++]
      val x = i % width
      val add = { n: Int -> if (!seen[n] && (d[n] > 0) == kept) { seen[n] = true; stack[end++] = n } }
      if (x > 0) add(i - 1)
      if (x < width - 1) add(i + 1)
      if (i >= width) add(i - width)
      if (i < width * (height - 1)) add(i + width)
    }
    found.add(stack.copyOf(end))
  }
  return found
}
