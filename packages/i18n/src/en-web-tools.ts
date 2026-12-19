export const enWebTools = {
  webTranscript: {
    hint: 'Select words or Shift-click a range to cut the video and audio. Captions spanning the cut get shorter.',
    local:
      'Speech is processed on this device. The first use requires a model download.',
  },
  webChapters: {
    downloadFile: 'Download .txt',
    copyYouTube: 'Copy YouTube text',
    copied: 'Copied. Paste it into the video description.',
    copyError: 'Could not copy the chapters.',
  },
  webTools: {
    inspector: 'Inspector',
    inspectorEmpty:
      'Select a clip on the timeline, then pick a tool to see its settings here.',
    shortcut: (keys: string) => `Shortcut: ${keys}`,
    freezing: 'Capturing the frame…',
    reversing: (percent: number) => `Reversing the clip… ${percent}%`,
  },
}

export type WebToolsStrings = typeof enWebTools
