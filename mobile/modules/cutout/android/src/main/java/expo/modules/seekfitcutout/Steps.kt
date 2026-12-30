package expo.modules.seekfitcutout

import android.graphics.Path
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.roundToInt

internal sealed interface Step
internal class TapStep(val tap: Tap) : Step

/** Points as x, y, x, y in photo pixels. */
internal class Stroke(val points: MutableList<Float>, val width: Float, val keep: Boolean, val soft: Boolean) : Step {
  fun path(from: Int = 0) = Path().apply {
    moveTo(points[from], points[from + 1])
    // A line of no length would draw nothing, so a single touch gets a tiny one.
    if (points.size - from <= 2) lineTo(points[from] + 0.1f, points[from + 1])
    for (i in from + 2 until points.size step 2) lineTo(points[i], points[i + 1])
  }

  fun add(x: Float, y: Float) {
    if (abs(x - points[points.size - 2]) + abs(y - points[points.size - 1]) >= 1.5f) { points.add(x); points.add(y) }
  }
}

/** What is needed to go on later. Positions are parts of the photo's size, because the stored photo may be a little smaller. */
internal class Work(val steps: List<Step>, val grid: Grid?) {
  fun toJson(width: Int, height: Int): String {
    fun part(v: Float, all: Int) = (v / all * 100000).roundToInt() / 100000.0
    val list = JSONArray()
    for (s in steps) list.put(when (s) {
      is TapStep -> JSONObject().put("tap", JSONArray().put(part(s.tap.x, width)).put(part(s.tap.y, height))).put("keep", s.tap.keep)
      is Stroke -> JSONObject().put("line", JSONArray().also { a -> s.points.forEachIndexed { i, v -> a.put(part(v, if (i % 2 == 0) width else height)) } })
        .put("width", part(s.width, width)).put("keep", s.keep).put("soft", s.soft)
    })
    return JSONObject().put("format", 1).put("steps", list).put("grid", grid?.toJson() ?: JSONObject.NULL).toString()
  }

  companion object {
    fun fromJson(text: String, width: Int, height: Int): Work {
      val o = JSONObject(text)
      require(o.getInt("format") == 1)
      val list = o.getJSONArray("steps")
      val steps = List(list.length()) { n ->
        val s = list.getJSONObject(n)
        val keep = s.getBoolean("keep")
        val at = s.optJSONArray("tap") ?: s.getJSONArray("line")
        val points = MutableList(at.length()) { i -> (at.getDouble(i) * if (i % 2 == 0) width else height).toFloat() }
        require(points.size >= 2 && points.size % 2 == 0)
        if (s.has("tap")) TapStep(Tap(points[0], points[1], keep)) else Stroke(points, (s.getDouble("width") * width).toFloat(), keep, s.optBoolean("soft"))
      }
      return Work(steps, if (o.isNull("grid")) null else Grid.fromJson(o.getJSONObject("grid")))
    }
  }
}
