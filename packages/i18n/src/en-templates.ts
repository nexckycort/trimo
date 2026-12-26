export const enTemplates = {
  templates: {
    title: 'Templates',
    emptyTitle: 'No templates yet',
    emptyHint:
      'Open the options (…) of a video in Videos and tap “Save as template”. Then use it to swap only the videos.',
    saveAsTemplate: 'Save as template',
    saved: (name: string) => `Saved as “${name}”`,
    saveFailed: 'Could not save the template',
    defaultName: (project: string) => `Template · ${project}`,
    openHint: 'Pick your videos to use it. Long press for more options.',
    moreOptions: (name: string) => `More options for ${name}`,
    slotCount: (count: number) => (count === 1 ? '1 video' : `${count} videos`),
    renameTitle: 'Rename template',
    deleteTitle: 'Delete template?',
    deleteMessage: 'Videos you made with it are kept.',
    use: 'Use template',
    pickHint: 'Your videos fill the slots in order. Tap a slot to change it.',
    select: (count: number) =>
      count === 1 ? 'Select 1 item' : `Select ${count} items`,
    next: 'Next',
    slot: (index: number, duration: string) => `Slot ${index}, ${duration}`,
    tooShort: (duration: string) =>
      `Too short: this slot needs a video of at least ${duration}, or a photo.`,
    someTooShort:
      'Some videos are shorter than their slot. Pick longer ones, or photos.',
    video: 'Video',
    audio: 'Audio',
    text: 'Text',
    trim: 'Trim',
    trimTitle: 'Choose the part that plays',
    trimPhoto: 'A photo fills the whole slot.',
    reframeHint: 'Drag the picture to choose what shows.',
    reframe: 'Position of the picture',
    swapHint: 'Hold a slot and drag it onto another to swap them.',
    moveBack: 'Move to the previous slot',
    moveForward: 'Move to the next slot',
    original: 'Original',
    replaceMusic: 'Replace',
    musicTooShort: (duration: string) =>
      `This song is too short: the music here lasts ${duration}.`,
    noMusic: 'This template has no music.',
    noTexts: 'This template has no text.',
    music: (index: number) => `Music ${index}`,
    missing: 'This template no longer exists.',
    corrupt: 'This template file is damaged.',
    fromNewerVersion:
      'This template was made with a newer version of Trimo. Update the app to use it.',
    mine: 'Your templates',
    drafts: 'Pick up where you left off',
    nestedPhotos: {
      name: '2026, photo by photo',
      tagline: 'Each photo ends up inside the next one',
      hint: 'Pick up to 10 photos: they repeat until every slot is full. A video is used as a still picture.',
      words: { left: 'my 2026', right: 'in pictures' },
    },
    yearEnd: {
      name: 'My 2026 rewind',
      tagline: 'Your year, cut to the beat',
      hint: 'Pick photos and videos: they repeat until every slot is full. Tap one to change it.',
      words: {
        rewind: 'rewinding 2026…',
        remember: 'remember this?',
        verbs: ['LAUGHED', 'TRAVELED', 'DANCED', 'LOVED'] as [
          string,
          string,
          string,
          string,
        ],
        thanks: 'thank you\nfor being here',
      },
    },
  },
}

export type TemplateStrings = typeof enTemplates
