package expo.modules.trimoengine

import android.content.res.AssetManager
import android.graphics.Typeface
import java.util.concurrent.ConcurrentHashMap

object TextFonts {
  private val fontId = Regex("^[A-Za-z0-9-]+$")
  private val cache = ConcurrentHashMap<String, Typeface>()

  @Volatile private var assets: AssetManager? = null

  fun install(assets: AssetManager) {
    this.assets = assets
  }

  // The expo-font config plugin copies the bundled fonts to the app's assets/fonts.
  fun typeface(id: String): Typeface {
    val manager = assets
    if (manager == null || id == "system" || !fontId.matches(id)) return Typeface.DEFAULT_BOLD
    return cache.getOrPut(id) {
      runCatching { Typeface.createFromAsset(manager, "fonts/$id.ttf") }.getOrDefault(Typeface.DEFAULT_BOLD)
    }
  }
}
