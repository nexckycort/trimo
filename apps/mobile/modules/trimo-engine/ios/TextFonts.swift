import CoreText
import Foundation

enum TextFonts {
  private static let lock = NSLock()
  private static var imported: [String: String] = [:]
  private static var descriptors: [String: CTFontDescriptor] = [:]

  static func register(_ fonts: [String: String]?) {
    guard let fonts, !fonts.isEmpty else { return }
    lock.withLock { imported.merge(fonts) { _, next in next } }
  }

  // Bundled fonts come from the app bundle (UIAppFonts, added by the expo-font config plugin); CoreText silently substitutes a missing one.
  static func font(_ id: String, size: CGFloat) -> CTFont {
    if let descriptor = importedDescriptor(id) { return CTFontCreateWithFontDescriptor(descriptor, size, nil) }
    if id != "system" {
      let font = CTFontCreateWithName(id as CFString, size, nil)
      if CTFontCopyPostScriptName(font) as String == id { return font }
    }
    return CTFontCreateUIFontForLanguage(.emphasizedSystem, size, nil)
      ?? CTFontCreateWithName("Helvetica-Bold" as CFString, size, nil)
  }

  static func prepareExport(_ fonts: [String: String]) throws {
    for (id, uri) in fonts {
      guard let found = descriptor(at: uri) else { throw TimelineExportError.unreadableMedia }
      lock.withLock { descriptors[id] = found }
    }
  }

  private static func descriptor(at uri: String) -> CTFontDescriptor? {
    let found = CTFontManagerCreateFontDescriptorsFromURL(resolveMediaURL(uri) as CFURL) as? [CTFontDescriptor]
    return found?.first
  }

  private static func importedDescriptor(_ id: String) -> CTFontDescriptor? {
    lock.withLock {
      if let known = descriptors[id] { return known }
      guard let uri = imported[id] else { return nil }
      let found = descriptor(at: uri)
      descriptors[id] = found
      return found
    }
  }
}
