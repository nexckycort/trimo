package expo.modules.trimoengine

import android.content.res.AssetManager
import android.graphics.Typeface
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

object TextFonts {
  private val fontId = Regex("^[A-Za-z0-9-]+$")
  private val cache = ConcurrentHashMap<String, Typeface>()
  private val imported = ConcurrentHashMap<String, String>()

  @Volatile private var assets: AssetManager? = null

  fun install(assets: AssetManager) {
    this.assets = assets
  }

  fun register(fonts: JSONObject?) {
    fonts?.keys()?.forEach { imported[it] = fonts.getString(it) }
  }

  fun typeface(id: String): Typeface {
    if (id == "system" || !fontId.matches(id)) return Typeface.DEFAULT_BOLD
    return cache[id] ?: load(id)?.also { cache[id] = it } ?: Typeface.DEFAULT_BOLD
  }

  // The expo-font config plugin copies the bundled fonts to the app's assets/fonts.
  private fun load(id: String): Typeface? {
    val uri = imported[id]
    return runCatching {
      if (uri != null) Typeface.createFromFile(MediaSize.fileOf(uri))
      else assets?.let { Typeface.createFromAsset(it, "fonts/$id.ttf") }
    }.getOrNull()
  }
}
