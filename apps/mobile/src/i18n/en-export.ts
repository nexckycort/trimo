export const enExport = {
  export: {
    title: 'Export',
    settings: (value: string) => `Export settings, ${value}`,
    audio: 'Audio',
    audioOnly: 'Audio only',
    audioOnlyHint: 'An M4A file, without video',
    audioOnlyNoAudio: 'This project has no audio',
    audioOnlyNeedsNormalSpeed:
      'Not available while a clip has a changed speed or plays in reverse',
    resolution: 'Resolution',
    resolutionHints: {
      smallest: 'Smallest file, quick to send',
      small: 'Smaller file, better for sharing',
      sharp: 'Sharp on phones and social media',
      largest: 'Most detail, largest file',
    },
    frameRate: 'Frame rate',
    fps: (fps: number) => `${fps} fps`,
    frameRateHints: {
      film: 'Film look',
      standard: 'Standard for most videos',
      smooth: 'Smoother motion, larger file',
    },
    codec: 'Codec',
    codecs: {
      h264: 'H.264, most compatible',
      hevc: 'HEVC, smaller files',
    },
    quality: 'Quality',
    qualities: {
      smaller: 'Smaller',
      recommended: 'Recommended',
      higher: 'Higher',
    },
    bitrate: (megabits: string) => `${megabits} Mbps`,
    videoSummary: (size: string, estimate: string) =>
      `${size} · Estimated file size: ${estimate}`,
    audioSummary: (estimate: string) =>
      `M4A · Estimated file size: ${estimate}`,
    exporting: (percent: number) => `Exporting… ${percent}%`,
    keepOpen: 'Keep Trimo open until the export finishes.',
    saved: 'Saved to gallery',
    share: 'Share',
    shareTitle: 'Share video',
    shareFailed: 'Could not share the video',
    shareAudioTitle: 'Share audio',
    savedToDownloads: 'Saved to Downloads',
    audioReady: 'Your audio is ready',
    done: 'Done',
    failed: 'The export failed',
    tryAgain: 'Try again',
  },
}

export type ExportStrings = typeof enExport
