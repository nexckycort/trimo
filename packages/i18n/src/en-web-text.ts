export const enWebText = {
  webText: {
    saveHint: (keys: string) => `${keys} saves, Esc undoes your changes`,
    color: 'Color',
    customColor: 'Custom color',
    strokeColor: 'Outline color',
    noWords: 'Type some text first.',
  },
  webCaptions: {
    batch: {
      tools: 'Caption batch tools',
      replace: 'Find & replace',
      sync: 'Shift timing',
      find: 'Find',
      replacement: 'Replace with',
      wholeWord: 'Whole words',
      matchCase: 'Match case',
      replaceHelp:
        'Fix repeated words across all captions. Titles stay as they are.',
      replaceCount: (count: number) =>
        count === 1
          ? '1 caption will change.'
          : `${count} captions will change.`,
      skipCount: (count: number) =>
        count === 1
          ? '1 caption would become empty and will be kept.'
          : `${count} captions would become empty and will be kept.`,
      preview: 'Preview of the first changes',
      applyReplacement: 'Apply replacement',
      offset: 'Offset (ms)',
      offsetHelp:
        'Use a negative number for earlier captions or a positive number for later ones. All captions move together without changing length.',
      atStart: "Captions already start at 0:00 and can't move earlier.",
      atEnd:
        "Captions already reach the end of the video and can't move later.",
      limited: (offset: string) =>
        `Limited to ${offset} ms to keep captions inside the timeline.`,
      firstCue: (before: string, after: string) =>
        `First caption: ${before} → ${after}.`,
      applyShift: 'Apply timing shift',
    },
    autoLabel: 'Detect the language automatically',
    model: 'Speech model',
    modelInfo: (size: string) => `Whisper base · ${size}`,
    privacy:
      'Captions are made in your browser. Your audio never leaves this computer.',
    download: (size: string) => `Download model (${size})`,
    downloading: 'Downloading the speech model…',
    downloadFailed:
      'The speech model could not be downloaded. Check your connection and try again.',
    saved: 'Saved on this computer',
    removeModel: 'Remove model',
    checking: 'Checking the speech model…',
    timelineChanged:
      'The clips changed during transcription. Generate captions again.',
    noSources:
      'Captions listen to video clips at normal speed with their sound on.',
  },
}

export type WebTextStrings = typeof enWebText
