export const enCompress = {
  compress: {
    title: 'Compress video',
    open: 'Compress video',
    target: 'Goal',
    presets: {
      whatsapp: 'WhatsApp',
      email: 'Email',
      high: 'Quality',
      size: 'Size',
    },
    hints: {
      whatsapp: '720p, looks great in a chat',
      email: 'Under 25 MB per video',
      high: '1080p, nearly identical to the original',
      size: 'Choose how much each video should weigh',
    },
    maxSize: 'Maximum size per video',
    megabytes: (value: number) => `${value} MB`,
    selection: (count: number, size: string) =>
      count === 1 ? `1 video · ${size}` : `${count} videos · ${size}`,
    estimate: (before: string, after: string, percent: number) =>
      `${before} → about ${after} (−${percent}%)`,
    tooLong: (size: string) =>
      `A video is too long for that size. It will weigh about ${size}.`,
    start: 'Compress',
    progress: (current: number, total: number) => (percent: number) =>
      total === 1
        ? `Compressing… ${percent}%`
        : `Compressing ${current} of ${total}… ${percent}%`,
    saved: (count: number) =>
      count === 1 ? 'Saved to gallery' : `${count} videos saved to gallery`,
    result: (before: string, after: string) => `${before} → ${after}`,
    failed: 'Couldn’t compress the video',
  },
}

export type CompressStrings = typeof enCompress
