package expo.modules.seekfitcutout

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import java.io.File
import java.util.UUID
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

internal const val MAX_SIDE = 2048f

/** Reads a photo, no larger than needed. */
internal fun decodePhoto(context: Context, value: String, side: Float = MAX_SIDE): Bitmap {
  val u = Uri.parse(value)
  val limit = { w: Int, h: Int -> min(1f, side / max(w, h)) }
  if (Build.VERSION.SDK_INT >= 28) {
    return ImageDecoder.decodeBitmap(if (u.scheme == "file") ImageDecoder.createSource(File(u.path!!)) else ImageDecoder.createSource(context.contentResolver, u)) { d, info, _ ->
      d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
      d.isMutableRequired = true
      val s = limit(info.size.width, info.size.height)
      if (s < 1) d.setTargetSize((info.size.width * s).roundToInt().coerceAtLeast(1), (info.size.height * s).roundToInt().coerceAtLeast(1))
    }
  }
  @Suppress("DEPRECATION")
  val full = MediaStore.Images.Media.getBitmap(context.contentResolver, u)
  val s = limit(full.width, full.height)
  return if (s < 1) Bitmap.createScaledBitmap(full, (full.width * s).roundToInt().coerceAtLeast(1), (full.height * s).roundToInt().coerceAtLeast(1), true) else full
}

/** Writes a temporary file and returns its address. */
internal fun writePhoto(context: Context, photo: Bitmap): String {
  val file = File(context.cacheDir, "cutout-${UUID.randomUUID()}.webp")
  @Suppress("DEPRECATION")
  val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
  file.outputStream().use { photo.compress(format, 95, it) }
  return Uri.fromFile(file).toString()
}
