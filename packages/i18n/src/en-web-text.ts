export const enWebText = {
  webText: {
    saveHint: (keys: string) => `${keys} saves, Esc undoes your changes`,
    color: 'Color',
    customColor: 'Custom color',
    strokeColor: 'Outline color',
    noWords: 'Type some text first.',
  },
  webCaptions: {
    auto: 'Auto',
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
    importFile: 'Import .srt or .vtt',
    imported: (count: number) =>
      count === 1 ? '1 caption imported' : `${count} captions imported`,
    importFailed: 'This file has no captions Trimo can read.',
    fileTooLarge: 'Choose a subtitle file no larger than 1 MiB.',
    timelineChanged:
      'The clips changed during transcription. Generate captions again.',
    noSources:
      'Captions listen to video clips at normal speed with their sound on.',
  },
}

export type WebTextStrings = typeof enWebText
