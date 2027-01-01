export const enWebText = {
  webText: {
    saveHint: (keys: string) => `${keys} saves, Esc undoes your changes`,
    color: 'Color',
    customColor: 'Custom color',
    strokeColor: 'Outline color',
    noWords: 'Type some text first.',
  },
  webCaptions: {
    missingSource:
      'Could not read all media. Your existing captions were kept.',
    removeFailed: 'Could not remove the model.',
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
      'Captions listen to video clips and voices with their sound on, except reversed clips.',
  },
}

export type WebTextStrings = typeof enWebText
