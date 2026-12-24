import ExpoModulesCore
import ImageIO
import PhotosUI
import UniformTypeIdentifiers

struct PickMediaOptions: Record {
  @Field var videosOnly: Bool = false
  @Field var multiple: Bool = false
  @Field var limit: Int = 0
  @Field var copyDirectory: String = ""
}

enum GalleryPickerError: Error {
  case unreadable
}

@MainActor
final class GalleryPicker: NSObject, PHPickerViewControllerDelegate, UIAdaptivePresentationControllerDelegate {
  private var finish: (([PHPickerResult]) -> Void)?

  func pick(_ options: PickMediaOptions, in context: AppContext?) async throws -> [[String: Any]] {
    guard let host = context?.utilities?.currentViewController() else { return [] }
    let directory = resolveMediaURL(options.copyDirectory)
    var picked: [[String: Any]] = []
    for result in await present(options, from: host) {
      picked.append(try await Self.describe(result, copyingTo: directory))
    }
    return picked
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    picker.dismiss(animated: true)
    complete(results)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    complete([])
  }

  private func present(_ options: PickMediaOptions, from host: UIViewController) async -> [PHPickerResult] {
    complete([])
    var configuration = PHPickerConfiguration(photoLibrary: .shared())
    configuration.filter = options.videosOnly ? .videos : .any(of: [.images, .videos])
    configuration.selectionLimit = options.multiple ? options.limit : 1
    configuration.selection = .ordered
    configuration.preferredAssetRepresentationMode = .current
    let picker = PHPickerViewController(configuration: configuration)
    picker.delegate = self
    return await withCheckedContinuation { continuation in
      finish = { continuation.resume(returning: $0) }
      host.present(picker, animated: true)
      picker.presentationController?.delegate = self
    }
  }

  private func complete(_ results: [PHPickerResult]) {
    let finish = finish
    self.finish = nil
    finish?(results)
  }

  private static func describe(_ result: PHPickerResult, copyingTo directory: URL) async throws -> [String: Any] {
    let provider = result.itemProvider
    if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
      let copy = try await copy(provider, as: .image, to: directory)
      let size = try imageSize(copy)
      return description(of: copy, uri: copy.absoluteString, kind: "image", probe: [
        "durationUs": 0, "width": size.width, "height": size.height,
      ])
    }
    if let uri = await GalleryMedia.reference(result.assetIdentifier) {
      return description(of: resolveMediaURL(uri), uri: uri, kind: "video", probe: try await VideoProbe.probe(uri: uri))
    }
    let copy = try await copy(provider, as: .movie, to: directory)
    let uri = copy.absoluteString
    return description(of: copy, uri: uri, kind: "video", probe: try await VideoProbe.probe(uri: uri))
  }

  private static func description(of file: URL, uri: String, kind: String, probe: [String: Double]) -> [String: Any] {
    let values: [String: Any] = ["uri": uri, "kind": kind, "bytes": Double(ProxyGenerator.fileSize(file))]
    return values.merging(probe) { current, _ in current }
  }

  private static func copy(_ provider: NSItemProvider, as type: UTType, to directory: URL) async throws -> URL {
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    return try await withCheckedThrowingContinuation { continuation in
      provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { source, error in
        continuation.resume(with: Result {
          guard let source else { throw error ?? GalleryPickerError.unreadable }
          let target = directory.appendingPathComponent(UUID().uuidString).appendingPathExtension(source.pathExtension)
          try FileManager.default.copyItem(at: source, to: target)
          return target
        })
      }
    }
  }

  private static func imageSize(_ url: URL) throws -> CGSize {
    guard
      let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = properties[kCGImagePropertyPixelWidth] as? CGFloat,
      let height = properties[kCGImagePropertyPixelHeight] as? CGFloat
    else { throw GalleryPickerError.unreadable }
    let sideways = (properties[kCGImagePropertyOrientation] as? UInt32 ?? 1) >= 5
    return sideways ? CGSize(width: height, height: width) : CGSize(width: width, height: height)
  }
}
