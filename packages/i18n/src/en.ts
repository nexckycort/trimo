import { enBrand } from './en-brand.ts'
import { enEditing } from './en-editing.ts'
import { enExport } from './en-export.ts'
import { enHome } from './en-home.ts'
import { enText } from './en-text.ts'
import { enVisual } from './en-visual.ts'

export const en = {
  ...enHome,
  ...enBrand,
  ...enEditing,
  ...enText,
  ...enVisual,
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
  relativeDate: {
    justNow: 'Just now',
    minutesAgo: (minutes: number) => `${minutes} min ago`,
    hoursAgo: (hours: number) => `${hours} h ago`,
    yesterday: 'Yesterday',
    daysAgo: (days: number) => `${days} days ago`,
  },
  recorder: {
    record: 'Record',
    startRecording: 'Start recording',
    stopRecording: 'Stop recording',
    pause: 'Pause recording',
    resume: 'Resume recording',
    paused: 'Paused',
    cancelCountdown: 'Cancel the countdown',
    flip: 'Switch camera',
    torchOn: 'Turn on the light',
    torchOff: 'Turn off the light',
    gridOn: 'Show the grid',
    gridOff: 'Hide the grid',
    timerOff: 'Timer off',
    timer: (seconds: number) => `${seconds} second timer`,
    timerShort: (seconds: number) => `${seconds}s`,
    quality: (quality: string) => `Resolution ${quality}`,
    teleprompter: 'Teleprompter',
    showTeleprompter: 'Show the teleprompter',
    hideTeleprompter: 'Hide the teleprompter',
    script: 'Script',
    scriptPlaceholder: 'Write or paste what you want to say',
    emptyScript: 'Tap to write your script',
    prompterHint: 'Tap to pause or resume the scrolling.',
    speed: 'Speed',
    fontSize: 'Text size',
    mirror: 'Mirror the text',
    permissionTitle: 'Record with Trimo',
    permissionBody:
      'Allow access to the camera to record videos, and to the microphone to record their sound.',
    allow: 'Allow access',
    openSettings: 'Open settings',
    recordFailed: 'The recording failed',
    recordFailedBody: 'Nothing was saved. Try recording again.',
    saveFailed: 'Could not save the recording',
    saveFailedBody: 'Make sure your phone has free space and try again.',
    cameraFailed: 'The camera could not start',
    cameraFailedBody: 'Close other apps that use the camera and try again.',
  },
  socialPreview: {
    title: 'Social preview',
    layouts: { off: 'Off', tiktok: 'TikTok', reels: 'Reels', shorts: 'Shorts' },
    name: '@your_name',
    follow: 'Follow',
    description: 'Here goes your video description #trimo',
    sound: 'Original sound',
    verticalOnly:
      'Social apps show vertical video. Set the canvas to 9:16 to preview it.',
  },
  voiceOver: {
    title: 'Record voice',
    record: 'Record',
    stop: 'Stop',
    muteVideo: 'Mute video',
    recording: 'Recording',
    level: 'Microphone level',
    denied: 'Trimo needs microphone access to record a voice-over.',
    openSettings: 'Open settings',
    failed: 'The recording could not be saved.',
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
  cutout: {
    title: 'Cutout',
    removeBackground: 'Remove background',
    finding: 'Finding the person…',
    problems: {
      tooLong: {
        title: 'Overlay too long',
        description:
          'Trim the overlay to one minute or less to remove its background.',
      },
      noPerson: {
        title: 'No person found',
        description:
          'Cutout keeps people. Try a video or photo where someone is clearly visible.',
      },
      unsupported: {
        title: 'Not available',
        description: 'This device cannot find people in videos.',
      },
      failed: {
        title: 'Could not remove the background',
        description:
          'Something went wrong while processing this overlay. Try again.',
      },
    },
  },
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
  ...enExport,
}

export type Strings = typeof en
