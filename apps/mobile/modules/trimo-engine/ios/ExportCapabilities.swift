import AVFoundation
import ExpoModulesCore

struct ExportCapabilitiesResult: Record {
  @Field var hevc: Bool = false
  @Field var maxFrameRate: Double = 0
}

enum ExportCapabilities {
  static func probe(uris: [String]) async -> ExportCapabilitiesResult {
    var maxFrameRate: Float = 0
    for uri in uris {
      maxFrameRate = max(maxFrameRate, await frameRate(uri))
    }
    var result = ExportCapabilitiesResult()
    result.hevc = AVAssetExportSession.allExportPresets().contains(AVAssetExportPresetHEVCHighestQuality)
    result.maxFrameRate = Double(maxFrameRate)
    return result
  }

  private static func frameRate(_ uri: String) async -> Float {
    guard let url = URL(string: uri) else { return 0 }
    let tracks = (try? await AVURLAsset(url: url).loadTracks(withMediaType: .video)) ?? []
    var rate: Float = 0
    for track in tracks {
      rate = max(rate, (try? await track.load(.nominalFrameRate)) ?? 0)
    }
    return rate
  }
}
