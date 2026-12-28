package expo.modules.seekfitcutout

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RectF
import android.util.TypedValue
import android.view.MotionEvent
import android.view.ViewConfiguration
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.nio.ByteBuffer
import java.util.concurrent.Executors
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

@SuppressLint("ViewConstructor")
class CutoutView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  /** busy: "opening" (reading the photo), "finding" or empty. ready: taps work. */
  val onChange by EventDispatcher()
  val onProblem by EventDispatcher()

  var brush = false
  var keep = true
  /** Width on the screen, so that zooming in makes the brush finer. */
  var brushSize = 32f
  /** The brush fades out towards its edge. */
  var soft = false

  private val worker = Executors.newSingleThreadExecutor()
  private val segmenter = Segmenter(context.applicationContext)
  var uri: String? = null
  /** Earlier work on this photo, to go on from there. */
  var work: String? = null
  private var opened: String? = null
  private var photo: Bitmap? = null
  private var ready = false
  private var failed = false
  private var finding = 0
  private var closed = false

  private val steps = mutableListOf<Step>()
  /** What the taps chose, before the brush. Null keeps the whole photo. */
  private var found: ByteArray? = null
  private var grid: Grid? = null
  private var changed = false
  private var mask: Bitmap? = null
  private var maskCanvas: Canvas? = null
  /** The mask from before a soft stroke. Its pieces overlap, so they cannot simply be added up like those of a hard one. */
  private var under: Bitmap? = null

  private val matrix = Matrix()
  private val inverse = Matrix()
  private var fitted = false
  private val density = resources.displayMetrics.density
  /** The brush paints half a centimetre above the finger, which would hide it otherwise. */
  private val above = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_MM, 5f, resources.displayMetrics)
  private val slop = ViewConfiguration.get(context).scaledTouchSlop

  private val smooth = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
  private val faint = Paint(Paint.FILTER_BITMAP_FLAG).apply { alpha = 70 }
  /** Draws the photo only where the mask was drawn before. The other way round, Android ignores empty mask pixels when saving. */
  private val inside = Paint(Paint.FILTER_BITMAP_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN) }
  private val plain = Paint()
  private val dot = Paint(Paint.ANTI_ALIAS_FLAG)

  init { setWillNotDraw(false) }

  fun open() {
    val value = uri ?: return
    if (value == opened) return
    opened = value
    val before = work
    run {
      val p = decodePhoto(context, value)
      // Work that cannot be read is no reason to refuse the photo.
      val earlier = before?.let { runCatching { Work.fromJson(it, p.width, p.height) }.getOrNull() }
      val mask0 = earlier?.grid?.enlarge(p.width, p.height)
      post {
        if (closed) return@post
        photo = p
        if (earlier != null) { steps.addAll(earlier.steps); grid = earlier.grid; found = mask0 }
        mask = Bitmap.createBitmap(p.width, p.height, Bitmap.Config.ALPHA_8).also { maskCanvas = Canvas(it) }
        rebuild()
        fit()
        tell()
      }
      segmenter.read(p)
      post { ready = true; tell() }
    }
    tell()
  }

  private fun run(job: () -> Unit) {
    if (closed) return
    worker.execute {
      try { job() } catch (e: Throwable) {
        // Also catches running out of memory, which the brush survives.
        post { if (!ready) failed = true; finding = 0; onProblem(mapOf("message" to (e.message ?: e.toString()))); tell() }
      }
    }
  }

  private fun tell() {
    onChange(mapOf("busy" to (if (!ready && !failed) "opening" else if (finding > 0) "finding" else ""), "ready" to ready, "steps" to steps.size, "changed" to changed))
  }

  fun undo() {
    if (steps.isEmpty()) return
    changed = true
    if (steps.removeAt(steps.lastIndex) is TapStep) find() else { rebuild(); invalidate() }
    tell()
  }

  private fun find() {
    val p = photo ?: return
    val taps = steps.filterIsInstance<TapStep>().map { it.tap }
    // Only "remove" taps have nothing to start from.
    if (taps.none { it.keep }) { found = null; grid = null; rebuild(); invalidate(); return }
    finding++
    run {
      val g = segmenter.segment(taps)
      val m = g.enlarge(p.width, p.height)
      post {
        finding = max(0, finding - 1)
        // A newer tap is already on its way.
        if (finding == 0 && !closed) { found = m; grid = g; rebuild(); invalidate() }
        tell()
      }
    }
  }

  /** The taps' choice first, then every brush stroke on top, so corrections by hand always win. */
  private fun rebuild() {
    val m = mask ?: return
    val f = found
    if (f == null) m.eraseColor(Color.BLACK) else {
      if (m.rowBytes == m.width) m.copyPixelsFromBuffer(ByteBuffer.wrap(f)) else {
        val padded = ByteArray(m.rowBytes * m.height)
        for (y in 0 until m.height) System.arraycopy(f, y * m.width, padded, y * m.rowBytes, m.width)
        m.copyPixelsFromBuffer(ByteBuffer.wrap(padded))
      }
    }
    for (s in steps) if (s is Stroke) paint(s.path(), s)
  }

  private fun paint(path: Path, s: Stroke) {
    val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
      strokeWidth = s.width
      color = Color.BLACK
      if (!s.keep) xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT)
      // Full in the middle and gone at the brush's edge.
      if (s.soft) { strokeWidth = s.width * 0.55f; maskFilter = BlurMaskFilter(s.width * 0.22f, BlurMaskFilter.Blur.NORMAL) }
    }
    maskCanvas?.drawPath(path, p)
  }

  /** Draws the whole soft stroke again, but only around its newest points. */
  private fun repaint(s: Stroke, from: Int) {
    val c = maskCanvas ?: return
    val base = under ?: return
    val r = RectF(s.points[from], s.points[from + 1], s.points[from], s.points[from + 1])
    for (i in from until s.points.size step 2) r.union(s.points[i], s.points[i + 1])
    r.inset(-s.width - 2, -s.width - 2)
    r.set(floor(r.left), floor(r.top), ceil(r.right), ceil(r.bottom))
    c.save()
    c.clipRect(r)
    c.drawColor(Color.TRANSPARENT, PorterDuff.Mode.CLEAR)
    c.drawBitmap(base, 0f, 0f, plain)
    paint(s.path(), s)
    c.restore()
  }

  // Zoom and touch

  private fun scaleNow() = FloatArray(9).let { matrix.getValues(it); it[Matrix.MSCALE_X] }

  private fun fitScale(): Float {
    val p = photo ?: return 1f
    return min((width - 2 * EDGE * density) / p.width, (height - 2 * EDGE * density) / p.height)
  }

  private fun fit() {
    val p = photo ?: return
    if (width == 0 || height == 0) return
    val s = fitScale()
    matrix.setScale(s, s)
    matrix.postTranslate((width - p.width * s) / 2, (height - p.height * s) / 2)
    fitted = true
    invalidate()
  }

  /** Keeps the photo in the middle when it is small and on the screen when it is large. */
  private fun settle() {
    val p = photo ?: return
    val r = RectF(0f, 0f, p.width.toFloat(), p.height.toFloat())
    matrix.mapRect(r)
    val m = EDGE * density
    // Room for the finger below the photo's lower edge.
    val foot = max(m, above + 4 * density)
    val dx = if (r.width() <= width - 2 * m) width / 2f - r.centerX() else if (r.left > m) m - r.left else if (r.right < width - m) width - m - r.right else 0f
    val dy = if (r.height() <= height - 2 * m) height / 2f - r.centerY() else if (r.top > m) m - r.top else if (r.bottom < height - foot) height - foot - r.bottom else 0f
    matrix.postTranslate(dx, dy)
    invalidate()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    val p = photo ?: return
    // The scale that fitted before the size changed: not zoomed, so fit again.
    val before = min((oldw - 2 * EDGE * density) / p.width, (oldh - 2 * EDGE * density) / p.height)
    if (!fitted || scaleNow() <= before * 1.01f) fit() else settle()
  }

  private var line: Stroke? = null
  private var fingers = 0
  private var moved = false
  private var startX = 0f
  private var startY = 0f
  private var lastX = 0f
  private var lastY = 0f
  /** Distance between the first two fingers, or 0. */
  private var lastSpan = 0f

  private fun toPhoto(x: Float, y: Float): FloatArray {
    matrix.invert(inverse)
    return floatArrayOf(x, y).also { inverse.mapPoints(it) }
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(e: MotionEvent): Boolean {
    val p = photo ?: return true
    val lifted = if (e.actionMasked == MotionEvent.ACTION_POINTER_UP) e.actionIndex else -1
    var cx = 0f
    var cy = 0f
    val count = e.pointerCount - if (lifted >= 0) 1 else 0
    for (i in 0 until e.pointerCount) if (i != lifted) { cx += e.getX(i) / count; cy += e.getY(i) / count }

    val span = if (count >= 2 && lifted < 0) hypot(e.getX(0) - e.getX(1), e.getY(0) - e.getY(1)) else 0f

    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        parent?.requestDisallowInterceptTouchEvent(true)
        fingers = 1
        moved = false
        startX = cx
        startY = cy
        if (brush) {
          val (x, y) = toPhoto(cx, cy - above)
          under = if (soft) mask?.copy(Bitmap.Config.ALPHA_8, false) else null
          line = Stroke(mutableListOf(x, y), brushSize * density / scaleNow(), keep, soft).also { paint(it.path(), it) }
        }
      }
      MotionEvent.ACTION_POINTER_DOWN -> {
        fingers = max(fingers, e.pointerCount)
        // The second finger means zooming, so what the first one painted goes away.
        if (line != null) { line = null; under = null; rebuild() }
      }
      MotionEvent.ACTION_MOVE -> {
        if (hypot(cx - startX, cy - startY) > slop) moved = true
        val l = line
        if (l != null) {
          val from = l.points.size - 2
          for (h in 0 until e.historySize) toPhoto(e.getHistoricalX(h), e.getHistoricalY(h) - above).let { l.add(it[0], it[1]) }
          toPhoto(cx, cy - above).let { l.add(it[0], it[1]) }
          // Only the new piece, so that long strokes stay quick.
          if (l.points.size > from + 2) { if (l.soft) repaint(l, from) else paint(l.path(from), l) }
        } else if (moved || fingers > 1) {
          matrix.postTranslate(cx - lastX, cy - lastY)
          if (span > 0 && lastSpan > 0) {
            val now = scaleNow()
            val f = (now * span / lastSpan).coerceIn(fitScale(), max(fitScale(), 6 * density)) / now
            matrix.postScale(f, f, cx, cy)
          }
          settle()
        }
      }
      MotionEvent.ACTION_UP -> {
        val l = line
        line = null
        under = null
        if (l != null) { steps.add(l); changed = true; tell() }
        else if (!brush && !failed && fingers == 1 && !moved) {
          val (x, y) = toPhoto(cx, cy)
          if (x >= 0 && y >= 0 && x < p.width && y < p.height) { steps.add(TapStep(Tap(x, y, keep))); changed = true; find(); tell() }
        }
      }
      MotionEvent.ACTION_CANCEL -> if (line != null) { line = null; under = null; rebuild() }
    }
    lastX = cx
    lastY = cy
    lastSpan = span
    invalidate()
    return true
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    val p = photo ?: return
    val m = mask ?: return
    canvas.save()
    canvas.concat(matrix)
    canvas.drawBitmap(p, 0f, 0f, faint)
    canvas.saveLayer(0f, 0f, p.width.toFloat(), p.height.toFloat(), null)
    canvas.drawBitmap(m, 0f, 0f, smooth)
    canvas.drawBitmap(p, 0f, 0f, inside)
    canvas.restore()
    canvas.restore()
    for (s in steps) if (s is TapStep) {
      val at = floatArrayOf(s.tap.x, s.tap.y)
      matrix.mapPoints(at)
      dot.color = Color.WHITE
      canvas.drawCircle(at[0], at[1], 8 * density, dot)
      dot.color = if (s.tap.keep) KEEP else REMOVE
      canvas.drawCircle(at[0], at[1], 6 * density, dot)
    }
    if (line != null) {
      dot.color = Color.WHITE
      dot.style = Paint.Style.STROKE
      dot.strokeWidth = 2 * density
      // Never smaller than can be seen.
      canvas.drawCircle(lastX, lastY - above, max(brushSize / 2, 3f) * density, dot)
      dot.style = Paint.Style.FILL
    }
  }

  /**
   * Saves what is left without the empty space around it. The result has the shape of its gallery tile (width / height),
   * so nothing is cut off there. Returns the address of a temporary file, and the work to go on with later.
   */
  fun save(ratio: Float, done: (Result<Map<String, String>>) -> Unit) {
    val p = photo
    val m = mask?.copy(Bitmap.Config.ALPHA_8, false)
    if (p == null || m == null) return done(Result.failure(IllegalStateException("The photo is not ready yet.")))
    val kept = Work(steps.toList(), grid)
    worker.execute {
      done(runCatching {
        val b = bounds(m) ?: throw IllegalStateException("Nothing is left of the photo. Bring something back first.")
        val margin = max(b.width(), b.height()) * 0.04f
        var w = b.width() + 2 * margin
        var h = b.height() + 2 * margin
        if (w / h > ratio) h = w / ratio else w = h * ratio
        val s = min(1f, MAX_SIDE / max(w, h))
        val out = Bitmap.createBitmap((w * s).roundToInt().coerceAtLeast(1), (h * s).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888)
        val c = Canvas(out)
        c.scale(s, s)
        c.translate(w / 2 - b.centerX(), h / 2 - b.centerY())
        c.drawBitmap(m, 0f, 0f, smooth)
        c.drawBitmap(p, 0f, 0f, inside)
        val saved = writePhoto(context, out)
        out.recycle()
        mapOf("uri" to saved, "work" to kept.toJson(p.width, p.height))
      })
    }
  }

  private fun bounds(m: Bitmap): RectF? {
    val bytes = ByteArray(m.rowBytes * m.height)
    m.copyPixelsToBuffer(ByteBuffer.wrap(bytes))
    var l = m.width
    var t = m.height
    var r = -1
    var b = -1
    for (y in 0 until m.height) for (x in 0 until m.width) if ((bytes[y * m.rowBytes + x].toInt() and 255) > 100) {
      if (x < l) l = x
      if (x > r) r = x
      if (y < t) t = y
      b = y
    }
    return if (r < 0) null else RectF(l.toFloat(), t.toFloat(), r + 1f, b + 1f)
  }

  fun close() {
    if (closed) return
    closed = true
    worker.execute { segmenter.close() }
    worker.shutdown()
  }

  private companion object {
    const val EDGE = 20
    val KEEP = Color.parseColor("#2E7D4F")
    val REMOVE = Color.parseColor("#B3261E")
  }
}
