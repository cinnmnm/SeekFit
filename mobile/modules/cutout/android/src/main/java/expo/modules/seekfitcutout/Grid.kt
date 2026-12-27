package expo.modules.seekfitcutout

import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.zip.Deflater
import java.util.zip.DeflaterOutputStream
import java.util.zip.InflaterInputStream
import kotlin.math.max
import kotlin.math.roundToInt

/** The outline that the model found, small enough to be kept with the photo. Cells hold the distance from the outline, see tidy. */
class Grid(private val cells: ByteArray, private val columns: Int, private val rows: Int) {
  /** How much of each photo pixel to keep, 0–255, row by row. Enlarging smoothly also gives the mask a soft edge. */
  fun enlarge(width: Int, height: Int): ByteArray {
    val mask = ByteArray(width * height)
    val stepX = used(width, width, height).toFloat() * SIZE / SIDE / width
    val stepY = used(height, width, height).toFloat() * SIZE / SIDE / height
    val left = IntArray(width)
    val part = FloatArray(width)
    for (x in 0 until width) {
      val gx = ((x + 0.5f) * stepX - 0.5f).coerceIn(0f, columns - 1.001f)
      left[x] = gx.toInt()
      part[x] = gx - left[x]
    }
    fun at(i: Int) = (cells[i].toInt() and 255) / 255f * 2 * FAR - FAR
    for (y in 0 until height) {
      val gy = ((y + 0.5f) * stepY - 0.5f).coerceIn(0f, rows - 1.001f)
      val top = gy.toInt()
      val fy = gy - top
      val a = top * columns
      val b = a + columns
      for (x in 0 until width) {
        val l = left[x]
        val fx = part[x]
        val upper = at(a + l) * (1 - fx) + at(a + l + 1) * fx
        val lower = at(b + l) * (1 - fx) + at(b + l + 1) * fx
        val v = upper * (1 - fy) + lower * fy
        mask[y * width + x] = ((v / 1.2f + 0.5f).coerceIn(0f, 1f) * 255).toInt().toByte()
      }
    }
    return mask
  }

  fun toJson(): JSONObject {
    val out = ByteArrayOutputStream()
    DeflaterOutputStream(out, Deflater(9)).use { it.write(cells) }
    return JSONObject().put("columns", columns).put("rows", rows).put("cells", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP))
  }

  companion object {
    /** The model sees the photo with this longest side … */
    const val SIDE = 1024
    /** … and answers with this many cells for it. */
    const val SIZE = 256
    const val FAR = 3f

    fun used(side: Int, width: Int, height: Int) = (side * SIDE.toFloat() / max(width, height)).roundToInt().coerceIn(1, SIDE)
    fun cellsFor(used: Int) = ((used * SIZE + SIDE - 1) / SIDE).coerceAtLeast(2)

    fun of(distances: FloatArray, columns: Int, rows: Int) =
      Grid(ByteArray(distances.size) { ((distances[it] + FAR) / (2 * FAR) * 255).roundToInt().toByte() }, columns, rows)

    fun fromJson(o: JSONObject): Grid {
      val columns = o.getInt("columns")
      val rows = o.getInt("rows")
      val cells = InflaterInputStream(Base64.decode(o.getString("cells"), Base64.DEFAULT).inputStream()).use { it.readBytes() }
      require(columns >= 2 && rows >= 2 && cells.size == columns * rows)
      return Grid(cells, columns, rows)
    }
  }
}
