package expo.modules.seekfitcutout

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.Executors
import kotlin.math.min

/** Shows a photo with changed colours, on a smaller copy so that it follows the sliders. */
@SuppressLint("ViewConstructor")
class AdjustView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  val onReady by EventDispatcher()
  val onProblem by EventDispatcher()

  var uri: String? = null
  var recipe: List<Int> = emptyList()
  private var opened: String? = null

  private val worker = Executors.newSingleThreadExecutor()
  private var photo: Bitmap? = null
  /** One is on the screen while the other is written. */
  private var shown: Bitmap? = null
  private var spare: Bitmap? = null
  private var next: Bitmap? = null
  private var working = false
  private var waiting = false
  private var closed = false
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)

  init { setWillNotDraw(false) }

  fun update() {
    val value = uri ?: return
    if (value == opened) return render()
    opened = value
    run {
      val p = decodePhoto(context, value, SIDE)
      val a = Bitmap.createBitmap(p.width, p.height, Bitmap.Config.ARGB_8888)
      val b = Bitmap.createBitmap(p.width, p.height, Bitmap.Config.ARGB_8888)
      post { if (!closed) { photo = p; shown = null; spare = a; next = b; render(); onReady(emptyMap<String, Any>()) } }
    }
  }

  /** Only the latest position of the sliders counts, so older ones that were not started are skipped. */
  private fun render() {
    val p = photo ?: return
    if (recipe.isEmpty()) return
    if (working) { waiting = true; return }
    val target = spare ?: return
    val values = recipe.toIntArray()
    working = true
    run {
      Recipe(values).apply(p, target)
      post {
        working = false
        spare = shown ?: next
        shown = target
        invalidate()
        if (waiting) { waiting = false; render() }
      }
    }
  }

  private fun run(job: () -> Unit) {
    if (closed) return
    worker.execute {
      try { job() } catch (e: Throwable) {
        post { working = false; onProblem(mapOf("message" to (e.message ?: e.toString()))) }
      }
    }
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val b = shown ?: return
    val s = min(width.toFloat() / b.width, height.toFloat() / b.height)
    val w = b.width * s
    val h = b.height * s
    canvas.drawBitmap(b, null, RectF((width - w) / 2, (height - h) / 2, (width + w) / 2, (height + h) / 2), paint)
  }

  fun close() {
    if (closed) return
    closed = true
    worker.shutdown()
  }

  private companion object { const val SIDE = 1000f }
}
