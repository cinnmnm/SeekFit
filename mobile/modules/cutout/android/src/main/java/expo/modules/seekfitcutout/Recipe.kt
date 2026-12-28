package expo.modules.seekfitcutout

import android.graphics.Bitmap

/** Colour changes worked out by src/lib/adjust.ts: 256 new values each for red, green and blue, then the saturation in thousandths. */
class Recipe(private val values: IntArray) {
  init { require(values.size == 769) { "Wrong colour table" } }

  /** Writes the changed colours of one picture into another of the same size, a few rows at a time to save memory. */
  fun apply(from: Bitmap, to: Bitmap) {
    val w = from.width
    val rows = 64
    val pixels = IntArray(w * rows)
    val saturation = values[768]
    var y = 0
    while (y < from.height) {
      val h = minOf(rows, from.height - y)
      from.getPixels(pixels, 0, w, 0, y, w, h)
      for (i in 0 until w * h) {
        val c = pixels[i]
        val alpha = c ushr 24
        if (alpha == 0) continue
        var r = values[(c shr 16) and 255]
        var g = values[256 + ((c shr 8) and 255)]
        var b = values[512 + (c and 255)]
        if (saturation != 1000) {
          val grey = (r * 299 + g * 587 + b * 114) / 1000
          r = (grey + (r - grey) * saturation / 1000).coerceIn(0, 255)
          g = (grey + (g - grey) * saturation / 1000).coerceIn(0, 255)
          b = (grey + (b - grey) * saturation / 1000).coerceIn(0, 255)
        }
        pixels[i] = (alpha shl 24) or (r shl 16) or (g shl 8) or b
      }
      to.setPixels(pixels, 0, w, 0, y, w, h)
      y += h
    }
  }
}
