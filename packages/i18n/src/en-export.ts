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
    formatHints: {
      video: 'H.264 or HEVC video with sound',
      gif: 'Silent and looping, for chats and docs',
      audio: 'The mixed sound, without video',
      fcpxml:
        'The timeline for Final Cut Pro and DaVinci Resolve, without media',
    },
    audioContainer: 'Audio format',
    audioContainers: { m4a: 'M4A', wav: 'WAV' },
    audioContainerHints: {
      m4a: 'Compressed AAC, small file',
      wav: 'Uncompressed, 16-bit stereo at 48 kHz',
    },
    loudness: 'Loudness',
    loudnessOptions: {
      off: 'Off',
      streaming: '−14',
      podcast: '−16',
      broadcast: '−23',
    },
    loudnessHints: {
      off: 'Keeps the volume you mixed',
      streaming: 'Streaming, −14 LUFS, peaks under −1 dBTP',
      podcast: 'Podcast, −16 LUFS, peaks under −1 dBTP',
      broadcast: 'Broadcast, −23 LUFS, peaks under −1 dBTP',
    },
    loudnessResult: (lufs: string) => `Loudness ${lufs} LUFS`,
    sizeLimit: 'Maximum size',
    sizeLimitOptions: { none: 'None', custom: 'Custom' },
    sizeLimitPreset: (megabytes: number) => `${megabytes} MB`,
    sizeLimitCustom: 'Limit in MB',
    sizeLimitHint: 'Lowers the quality to fit',
    sizeLimitNone: 'Uses the quality you chose',
    sizeLimitTooSmall: (size: string) =>
      `Too small for the whole video. The smallest file is about ${size}.`,
    gifWidth: 'Width',
    gifWidthOption: (width: number) => `${width} px`,
    gifHint: 'Large GIFs grow quickly: pick a smaller width or frame rate',
    gifTooLong: (seconds: number) =>
      `A GIF this size can be at most ${seconds} seconds long. Shorten the project or pick a smaller size.`,
    watermark: 'Trimo watermark',
    watermarkHint: 'The name in a corner, small',
    watermarkEdge: 'Watermark height',
    watermarkSide: 'Watermark side',
    watermarkPlaces: {
      top: 'Top',
      bottom: 'Bottom',
      left: 'Left',
      right: 'Right',
    },
    outro: 'Trimo ending',
    outroHint: 'Two seconds with the logo after your video',
    subtitles: 'Also save subtitles',
    subtitlesHint: 'A separate file with the captions',
    subtitlesNone: 'This project has no captions',
    subtitleFormat: 'Subtitle format',
    subtitleFormats: { srt: 'SRT', vtt: 'VTT', both: 'Both' },
    fcpxmlNote:
      'Media files are not included. Final Cut Pro and DaVinci Resolve ask you to relink them.',
    summary: (format: string, estimate: string) =>
      `${format} · Estimated file size: ${estimate}`,
    savedGif: 'GIF saved to gallery',
    fcpxmlReady: 'Your timeline is ready',
    shareFile: (extension: string) => `Share .${extension}`,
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
