package expo.modules.seekfitcutout

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.graphics.Bitmap
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import kotlin.math.max
import kotlin.math.roundToInt

/** A tap in photo pixels. */
class Tap(val x: Float, val y: Float, val keep: Boolean)

/** MobileSAM: reads the photo once, then answers each set of taps quickly. Use it from one thread. */
class Segmenter(private val context: Context) {
  /** Loads the library, so only when it is needed and never on the main thread. */
  private val env by lazy { OrtEnvironment.getEnvironment() }
  private var decoder: OrtSession? = null
  private var embedding: OnnxTensor? = null
  private var scale = 1f
  private var usedWidth = 0
  private var usedHeight = 0

  private fun session(name: String): OrtSession {
    val bytes = context.assets.open("cutout/$name.onnx").use { it.readBytes() }
    return OrtSession.SessionOptions().use { o ->
      o.setIntraOpNumThreads(4)
      env.createSession(bytes, o)
    }
  }

  fun read(photo: Bitmap) {
    scale = SIDE.toFloat() / max(photo.width, photo.height)
    usedWidth = (photo.width * scale).roundToInt().coerceIn(1, SIDE)
    usedHeight = (photo.height * scale).roundToInt().coerceIn(1, SIDE)
    val small = Bitmap.createScaledBitmap(photo, usedWidth, usedHeight, true)
    val pixels = IntArray(usedWidth * usedHeight)
    small.getPixels(pixels, 0, usedWidth, 0, 0, usedWidth, usedHeight)
    if (small !== photo) small.recycle()

    val area = SIDE * SIDE
    val input = ByteBuffer.allocateDirect(3 * area * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
    for (y in 0 until usedHeight) for (x in 0 until usedWidth) {
      val p = pixels[y * usedWidth + x]
      val at = y * SIDE + x
      input.put(at, ((p shr 16 and 255) - 123.675f) / 58.395f)
      input.put(area + at, ((p shr 8 and 255) - 116.28f) / 57.12f)
      input.put(2 * area + at, ((p and 255) - 103.53f) / 57.375f)
    }
    // The encoder needs a lot of memory, so it is only open while it works.
    session("encoder").use { encoder ->
      OnnxTensor.createTensor(env, input, longArrayOf(1, 3, SIDE.toLong(), SIDE.toLong())).use { image ->
        encoder.run(mapOf("image" to image)).use { result ->
          val out = (result.get(0) as OnnxTensor).floatBuffer
          val copy = ByteBuffer.allocateDirect(out.remaining() * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
          copy.put(out)
          copy.rewind()
          embedding?.close()
          embedding = OnnxTensor.createTensor(env, copy, longArrayOf(1, 256, 64, 64))
        }
      }
    }
    if (decoder == null) decoder = session("decoder")
  }

  /** How much of each photo pixel to keep, 0–255, row by row. */
  fun segment(taps: List<Tap>, width: Int, height: Int): ByteArray {
    val points = FloatBuffer.allocate((taps.size + 1) * 3)
    for (t in taps) points.put(t.x * scale).put(t.y * scale).put(if (t.keep) 1f else 0f)
    points.put(0f).put(0f).put(-1f)
    points.rewind()
    val out = OnnxTensor.createTensor(env, points, longArrayOf(1, taps.size + 1L, 3)).use { p ->
      decoder!!.run(mapOf("embedding" to embedding!!, "points" to p)).use { r ->
        val b = (r.get(0) as OnnxTensor).floatBuffer
        FloatArray(b.remaining()).also { b.get(it) }
      }
    }
    // One tap can mean a sleeve or the whole coat, so the model offers three answers. More taps have one answer.
    val scores = 4 * GRID * GRID
    val best = if (taps.size == 1) (1..3).maxByOrNull { out[scores + it] }!! else 0
    val columns = ((usedWidth * GRID + SIDE - 1) / SIDE).coerceAtLeast(2)
    val rows = ((usedHeight * GRID + SIDE - 1) / SIDE).coerceAtLeast(2)
    return enlarge(tidy(out, best * GRID * GRID, GRID, columns, rows), columns, rows, width, height)
  }

  /** Smooth enlargement, which also gives the mask a soft edge. */
  private fun enlarge(values: FloatArray, columns: Int, rows: Int, width: Int, height: Int): ByteArray {
    val mask = ByteArray(width * height)
    val stepX = usedWidth.toFloat() / width * GRID / SIDE
    val stepY = usedHeight.toFloat() / height * GRID / SIDE
    val left = IntArray(width)
    val part = FloatArray(width)
    for (x in 0 until width) {
      val gx = ((x + 0.5f) * stepX - 0.5f).coerceIn(0f, columns - 1.001f)
      left[x] = gx.toInt()
      part[x] = gx - left[x]
    }
    for (y in 0 until height) {
      val gy = ((y + 0.5f) * stepY - 0.5f).coerceIn(0f, rows - 1.001f)
      val top = gy.toInt()
      val fy = gy - top
      val a = top * columns
      val b = a + columns
      for (x in 0 until width) {
        val l = left[x]
        val fx = part[x]
        val upper = values[a + l] * (1 - fx) + values[a + l + 1] * fx
        val lower = values[b + l] * (1 - fx) + values[b + l + 1] * fx
        val v = upper * (1 - fy) + lower * fy
        mask[y * width + x] = ((v / 1.2f + 0.5f).coerceIn(0f, 1f) * 255).toInt().toByte()
      }
    }
    return mask
  }

  fun close() {
    embedding?.close()
    decoder?.close()
    embedding = null
    decoder = null
  }

  private companion object {
    const val SIDE = 1024
    const val GRID = 256
  }
}
