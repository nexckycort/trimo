export const en = {
  common: {
    cancel: 'Cancel',
    close: 'Close',
    delete: 'Delete',
    save: 'Save',
  },
  projects: {
    newProject: 'New project',
    emptyTitle: 'Create your first video',
    emptyBody: 'Pick clips and photos from your gallery to start editing.',
    about: 'About Trimo',
    openHint: 'Opens the project. Long press for more options.',
    moreOptions: (name: string) => `More options for ${name}`,
    clipCount: (count: number) => (count === 1 ? '1 clip' : `${count} clips`),
    rename: 'Rename',
    renameTitle: 'Rename project',
    deleteTitle: 'Delete project?',
    deleteMessage:
      'Its imported videos will be removed from Trimo. Originals in your gallery are kept.',
  },
  relativeDate: {
    justNow: 'Just now',
    minutesAgo: (minutes: number) => `${minutes} min ago`,
    hoursAgo: (hours: number) => `${hours} h ago`,
    yesterday: 'Yesterday',
    daysAgo: (days: number) => `${days} days ago`,
  },
  editor: {
    export: 'Export',
    play: 'Play',
    pause: 'Pause',
    undo: 'Undo',
    redo: 'Redo',
    split: 'Split',
    add: 'Add',
    missing: 'This project no longer exists.',
    corrupt: 'This project file is damaged and could not be opened.',
    fromNewerVersion:
      'This project was saved by a newer version of Trimo. Update the app to open it.',
  },
  export: {
    title: 'Export',
    estimate: (size: string) => `About ${size}`,
    exporting: (percent: number) => `Exporting… ${percent}%`,
    keepOpen: 'Keep Trimo open until the export finishes.',
    saved: 'Saved to gallery',
    share: 'Share',
    shareTitle: 'Share video',
    shareFailed: 'Could not share the video',
    done: 'Done',
    failed: 'The export failed',
    tryAgain: 'Try again',
  },
  about: {
    tagline: 'Free, open-source video editor',
    version: (version: string) => `Version ${version}`,
    privacy: 'Privacy policy',
    website: 'Website',
    contact: 'Contact',
  },
}

export type Strings = typeof en
