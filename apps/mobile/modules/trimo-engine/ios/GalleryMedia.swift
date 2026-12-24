import AVFoundation
import Photos

// Reads library videos in place. The assets stay retained because Photos ties the right to read each file to its AVURLAsset.
enum GalleryMedia {
  private static let prefix = "ph://"
  private static let lock = NSLock()
  private static var opened: [String: AVURLAsset] = [:]

  static func url(for uri: String) -> URL? {
    guard uri.hasPrefix(prefix), let url = lock.withLock({ opened[uri]?.url }) else { return nil }
    return FileManager.default.fileExists(atPath: url.path) ? url : nil
  }

  static func open(_ uris: [String]) async {
    for uri in Set(uris) where uri.hasPrefix(prefix) && url(for: uri) == nil {
      guard let asset = libraryAsset(uri), let video = await original(of: asset, downloading: true) else { continue }
      lock.withLock { opened[uri] = video }
    }
  }

  static func unreadable(_ uris: [String]) async -> [String] {
    var missing: [String] = []
    for uri in uris where uri.hasPrefix(prefix) {
      if libraryAsset(uri) == nil {
        lock.withLock { opened[uri] = nil }
      }
      await open([uri])
      if url(for: uri) == nil {
        missing.append(uri)
      }
    }
    return missing
  }

  static func reference(_ identifier: String?) async -> String? {
    guard let identifier else { return nil }
    let status = await PHPhotoLibrary.requestAuthorization(for: .readWrite)
    let uri = prefix + identifier
    guard
      status == .authorized || status == .limited,
      let asset = libraryAsset(uri),
      !PHAssetResource.assetResources(for: asset).contains(where: { $0.type == .fullSizeVideo }),
      let video = await original(of: asset, downloading: false)
    else { return nil }
    lock.withLock { opened[uri] = video }
    return uri
  }

  private static func libraryAsset(_ uri: String) -> PHAsset? {
    PHAsset.fetchAssets(withLocalIdentifiers: [String(uri.dropFirst(prefix.count))], options: nil).firstObject
  }

  private static func original(of asset: PHAsset, downloading: Bool) async -> AVURLAsset? {
    let options = PHVideoRequestOptions()
    options.version = .original
    options.deliveryMode = .highQualityFormat
    options.isNetworkAccessAllowed = downloading
    let video = await withCheckedContinuation { continuation in
      PHImageManager.default().requestAVAsset(forVideo: asset, options: options) { video, _, _ in
        continuation.resume(returning: video as? AVURLAsset)
      }
    }
    return video?.url.isFileURL == true ? video : nil
  }
}

func openMediaURL(_ uri: String) async -> URL {
  await GalleryMedia.open([uri])
  return resolveMediaURL(uri)
}
