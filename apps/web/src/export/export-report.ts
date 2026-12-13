import type { ExportReport } from '@trimo/agent'
import { BlobSource, Input, MP4 } from 'mediabunny'

export const inspectExport = async (
  file: Blob
): Promise<typeof ExportReport.Type> => {
  const input = new Input({ formats: [MP4], source: new BlobSource(file) })
  try {
    const [video, audio, duration, mime] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
      input.computeDuration(),
      input.getMimeType(),
    ])
    if (!video && !audio) throw new Error('The export contains no media tracks')
    const [videoCodec, audioCodec, videoStats] = await Promise.all([
      video?.getCodecParameterString(),
      audio?.getCodecParameterString(),
      video?.computePacketStats(120),
    ])
    return {
      container: !video && audio?.codec === 'aac' ? 'm4a' : 'mp4',
      mime,
      durationUs: Math.round(duration * 1_000_000),
      sizeBytes: file.size,
      averageBitrate:
        duration > 0 ? Math.round((file.size * 8) / duration) : null,
      video: video
        ? {
            codec: video.codec,
            codecString: videoCodec ?? null,
            width: video.displayWidth,
            height: video.displayHeight,
            sampledFps: videoStats?.averagePacketRate || null,
            sampledPackets: videoStats?.packetCount ?? 0,
          }
        : null,
      audio: audio
        ? {
            codec: audio.codec,
            codecString: audioCodec ?? null,
            channels: audio.numberOfChannels,
            sampleRate: audio.sampleRate,
          }
        : null,
    }
  } finally {
    input.dispose()
  }
}
