export const enExport = {
  export: {
    temporaryVideo:
      'Could not save to Photos. Use Share to save the video to Files before leaving.',
    photosPermission:
      'Allow Trimo to add videos to Photos in Settings, then try again.',
    sizeLimitInvalid: 'Enter a size between 0.25 and 4096 MB',
    title: 'Export',
    localMissingTitle: 'Missing project files',
    localMissingMessage:
      'A local file is missing. Replace or remove it to export.',
    missingTitle: 'Media missing from your gallery',
    missingMessage: (count: number) =>
      count === 1
        ? 'One item in this project uses a video or photo that was deleted from your gallery. Replace it to export.'
        : `${count} items in this project use videos or photos that were deleted from your gallery. Replace them to export.`,
    settings: (value: string) => `Export settings, ${value}`,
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
    fps: (fps: number) => `${fps} FPS`,
    frameRateHints: {
      film: 'Film look.',
      standard: 'Smooth motion for everyday videos.',
      smooth: 'Smoother motion, larger file.',
    },
    codec: 'Codec',
    codecs: {
      h264: 'H.264, most compatible',
      hevc: 'HEVC, smaller files',
    },
    codecHints: {
      h264: 'Works on the most devices.',
      hevc: 'Smaller files. Some older devices cannot open them.',
    },
    quality: 'Quality',
    qualities: {
      smaller: 'Low',
      recommended: 'Recommended',
      higher: 'High',
    },
    qualityHints: {
      smaller: 'Smaller file, with less detail.',
      recommended: 'A balance of quality and size.',
      higher: 'More detail, larger file.',
    },
    bitrate: (megabits: string) => `${megabits} Mbps`,
    videoSummary: (size: string, estimate: string) =>
      `${size} · Estimated file size: ${estimate}`,
    estimatedSize: (estimate: string) => `Estimated size: ${estimate}`,
    advanced: 'Advanced settings',
    advancedHint: 'Codec, size, audio and subtitles',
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
    format: 'Format',
    formats: {
      video: 'Video',
      gif: 'GIF',
      audio: 'Audio',
      fcpxml: 'FCPXML',
    },
    formatHints: { audio: 'The mixed sound, without video' },
    audioContainer: 'Audio format',
    audioContainers: { m4a: 'M4A', wav: 'WAV' },
    audioContainerHints: {
      m4a: 'Compressed AAC, small file.',
      wav: 'Uncompressed, 16-bit stereo at 48 kHz.',
    },
    loudness: 'Audio normalization',
    loudnessHint: 'Adjusts the volume to where you publish.',
    loudnessOptions: {
      off: 'Off',
      streaming: '−14',
      podcast: '−16',
      broadcast: '−23',
    },
    loudnessNames: {
      off: 'Original',
      streaming: 'Social',
      podcast: 'Podcast',
      broadcast: 'TV',
    },
    loudnessDetails: {
      off: 'No change',
      streaming: '−14 LUFS',
      podcast: '−16 LUFS',
      broadcast: '−23 LUFS',
    },
    loudnessResult: (lufs: string) => `Loudness ${lufs} LUFS`,
    sizeLimit: 'Maximum file size',
    sizeLimitOptions: { none: 'No limit', custom: 'Custom' },
    sizeLimitPreset: (megabytes: number) => `${megabytes} MB`,
    sizeLimitCustom: 'Limit in MB',
    sizeLimitHint: 'Limiting the size can lower the quality.',
    sizeLimitTooSmall: (size: string) =>
      `Too small for the whole video. The smallest file is about ${size}.`,
    gifWidth: 'Width',
    gifWidthOption: (width: number) => `${width} px`,
    gifHint: 'Large GIFs grow quickly: pick a smaller width or frame rate.',
    gifTooLong: (seconds: number) =>
      `A GIF this size can be at most ${seconds} seconds long. Shorten the project or pick a smaller size.`,
    subtitles: 'Export subtitles',
    subtitlesHint: 'Save as a separate file.',
    subtitlesNone: 'This project has no captions',
    subtitleFormats: { srt: 'SRT (.srt)', vtt: 'WebVTT (.vtt)' },
    fcpxmlNote:
      'Media files are not included. Final Cut Pro and DaVinci Resolve ask you to relink them.',
    savedGif: 'GIF saved to gallery',
    fcpxmlReady: 'Your timeline is ready',
    shareGifTitle: 'Share GIF',
    shareFcpxmlTitle: 'Share timeline',
    shareSubtitlesTitle: 'Share subtitles',
    tryAgain: 'Try again',
    lowerResolution: (label: string) =>
      `This phone may not handle ${label}. Try a lower resolution.`,
    exportAt: (label: string) => `Export at ${label}`,
  },
}

export type ExportStrings = typeof enExport
