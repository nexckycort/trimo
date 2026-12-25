import { enAudioMix } from './en-audio-mix.ts'
import { enBrand } from './en-brand.ts'
import { enCompress } from './en-compress.ts'
import { enEditing } from './en-editing.ts'
import { enExport } from './en-export.ts'
import { enFeedback } from './en-feedback.ts'
import { enHome } from './en-home.ts'
import { enRecorder } from './en-recorder.ts'
import { enStoryboard } from './en-storyboard.ts'
import { enTemplates } from './en-templates.ts'
import { enTextDesigns } from './en-text-designs.ts'
import { enText } from './en-text.ts'
import { enTranscript } from './en-transcript.ts'
import { enTransfer } from './en-transfer.ts'
import { enVisual } from './en-visual.ts'

export const en = {
  ...enHome,
  ...enTemplates,
  ...enBrand,
  ...enEditing,
  ...enText,
  ...enTextDesigns,
  ...enVisual,
  ...enStoryboard,
  projectFile: {
    packing: (percent: number) => `Preparing the project… ${percent}%`,
    importing: (percent: number) => `Importing… ${percent}%`,
    shareTitle: 'Share project',
    largeTitle: 'Large project',
    largeMessage: (size: string) =>
      `This project and its media take ${size}. Sharing it can take a while and use a lot of storage.`,
    shareAnyway: 'Share',
    shareFailed: 'Could not share the project',
    importFailed: 'Could not import the project',
    shareError: 'Something went wrong preparing the project. Try again.',
    importUnreadable:
      'Trimo could not read this file. Check that it finished downloading, then try again.',
    noSpace:
      'There is not enough free space. Free up some storage and try again.',
    notAProject: 'This file is not a Trimo project.',
    corrupt: 'This project file is damaged and could not be imported.',
    fromNewerVersion:
      'This project was made with a newer version of Trimo. Update the app to import it.',
  },
  ...enTransfer,
  relativeDate: {
    justNow: 'Just now',
    minutesAgo: (minutes: number) => `${minutes} min ago`,
    hoursAgo: (hours: number) => `${hours} h ago`,
    yesterday: 'Yesterday',
    daysAgo: (days: number) => `${days} days ago`,
  },
  ...enRecorder,
  ...enCompress,
  ...enAudioMix,
  ...enExport,
  ...enFeedback,
  ...enTranscript,
}

export type Strings = typeof en
