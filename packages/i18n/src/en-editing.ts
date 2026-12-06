export const enEditing = {
  common: {
    cancel: 'Cancel',
    close: 'Close',
    delete: 'Delete',
    save: 'Save',
    back: 'Back',
    done: 'Done',
    loading: 'Loading…',
  },
  editor: {
    export: 'Export',
    play: 'Play',
    pause: 'Pause',
    undo: 'Undo',
    redo: 'Redo',
    split: 'Split',
    add: 'Add',
    edit: 'Edit',
    missing: 'This project no longer exists.',
    corrupt: 'This project file is damaged and could not be opened.',
    fromNewerVersion:
      'This project was saved by a newer version of Trimo. Update the app to open it.',
    previewFailed:
      'The preview could not be shown. Update Trimo to the latest version.',
    previewProblem:
      'Some media could not be loaded and is left out of the preview.',
  },
  timing: {
    speed: 'Speed',
    presets: 'Speed presets',
    reverse: 'Reverse',
    freeze: 'Freeze',
    duplicate: 'Duplicate',
    replace: 'Replace',
    reverseTooLong:
      'Reverse works on clips up to 30 seconds. Split the clip first.',
    reverseFailed: 'This clip could not be reversed.',
    freezeFailed: 'The frame could not be captured.',
  },
  audio: {
    add: 'Audio',
    music: 'Music',
    volume: 'Volume',
    musicVolume: 'Audio volume',
    clipVolume: 'Clip volume',
    mute: 'Mute',
    unmute: 'Unmute',
    muteMainTrack: 'Mute clip audio',
    unmuteMainTrack: 'Unmute clip audio',
    deleteMusic: 'Delete audio',
    fade: 'Fade',
    fadeIn: 'Fade in',
    fadeOut: 'Fade out',
    extract: 'Extract',
  },
  beats: {
    title: 'Beats',
    mark: 'Mark',
    detect: 'Detect',
    clear: 'Clear',
    analyzing: 'Finding beats…',
    failed: 'Could not find the beats in this audio.',
    noAudio: 'Add music to detect its beats.',
  },
}

export type EditingStrings = typeof enEditing
