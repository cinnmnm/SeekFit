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

/** A tap in photo pixels. */
class Tap(val x: Float, val y: Float, val keep: Boolean)

private const val SIDE = Grid.SIDE
private const val GRID = Grid.SIZE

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
    usedWidth = Grid.used(photo.width, photo.width, photo.height)
    usedHeight = Grid.used(photo.height, photo.width, photo.height)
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

  fun segment(taps: List<Tap>): Grid {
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
    val columns = Grid.cellsFor(usedWidth)
    val rows = Grid.cellsFor(usedHeight)
    return Grid.of(tidy(out, best * GRID * GRID, GRID, columns, rows), columns, rows)
  }

  fun close() {
    embedding?.close()
    decoder?.close()
    embedding = null
    decoder = null
  }
}
