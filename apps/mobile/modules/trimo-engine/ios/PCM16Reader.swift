import AVFoundation

enum PCM16Reader {
  static func read(
    asset: AVAsset,
    track: AVAssetTrack,
    range: CMTimeRange,
    failure: Error,
    consume: ([Int16], Int, Int, Double, Double) -> Void
  ) throws {
    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = range
    let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ])
    output.alwaysCopiesSampleData = false
    guard reader.canAdd(output) else { throw failure }
    reader.add(output)
    guard reader.startReading() else { throw reader.error ?? failure }

    var samples: [Int16] = []
    while let buffer = output.copyNextSampleBuffer() {
      guard
        let block = CMSampleBufferGetDataBuffer(buffer),
        let format = CMSampleBufferGetFormatDescription(buffer),
        let description = CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee
      else { continue }
      let channels = max(Int(description.mChannelsPerFrame), 1)
      let sampleRate = description.mSampleRate
      let length = CMBlockBufferGetDataLength(block)
      let count = length / MemoryLayout<Int16>.size
      if samples.count < count {
        samples = [Int16](repeating: 0, count: count)
      }
      let status = samples.withUnsafeMutableBytes { bytes in
        CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: bytes.baseAddress!)
      }
      guard status == kCMBlockBufferNoErr else { continue }
      let bufferUs = CMSampleBufferGetPresentationTimeStamp(buffer).microseconds
      consume(samples, count, channels, sampleRate, bufferUs)
    }
    guard reader.status == .completed else { throw reader.error ?? failure }
  }
}
