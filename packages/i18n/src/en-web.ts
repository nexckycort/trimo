export const enWeb = {
  webExport: {
    elapsed: (time: string) => `Elapsed ${time}`,
    remaining: (time: string) => `Remaining ${time}`,
    cancelling: 'Cancelling…',
    ready: 'Export complete',
    save: 'Save as…',
    download: 'Download',
    saved: 'File saved',
    downloading: 'Download started',
    saveFailed: 'Could not save the export',
    unsupported: 'Your browser cannot encode with these settings.',
    opusWarning:
      'This browser exports Opus audio because it cannot encode AAC. The file may not play on some phones or apps.',
    audioSummary: (format: string, estimate: string) =>
      `${format} · Estimated file size: ${estimate}`,
  },
  webCompress: {
    choose: 'Choose videos',
    queue: 'Videos to compress',
    waiting: 'Waiting',
    cancelled: 'Cancelled',
    failed: 'Couldn’t compress it',
    cancelOne: (name: string) => `Cancel ${name}`,
    cancelAll: 'Cancel all',
    saveOne: (name: string) => `Save ${name}`,
    savedOne: 'Saved',
  },
  webBrand: {
    failed: 'Could not update the brand kit.',
  },
  web: {
    unsupportedTitle: 'Open Trimo in Chrome or Edge',
    unsupportedBody:
      'The web editor needs WebCodecs and WebGPU, which for now only Chrome and Edge on a computer support.',
    isolationTitle: 'Trimo could not start',
    isolationBody:
      'This page was loaded without cross-origin isolation, which the editor needs to process video. Reload it, and if it keeps happening, let us know.',
    gpuTitle: 'Trimo could not find a working GPU',
    gpuBody:
      'The editor needs WebGPU with hardware acceleration. Turn on graphics acceleration in your browser settings and reload; in Brave and Chrome check brave://gpu or chrome://gpu. If it still fails, open Trimo in Chrome or Edge.',
    engineFailed: 'The preview hit a problem',
    emptyBody:
      'Create a project, then add videos and photos from your computer.',
    untitled: 'Untitled project',
    backToProjects: 'Back to my videos',
    preview: 'Preview',
    tools: 'Tools',
    timeline: 'Timeline',
    playhead: 'Playhead position',
    duration: 'Duration',
    fullscreen: 'Full screen',
    exitFullscreen: 'Exit full screen',
    filterKinds: {
      mono: 'B&W',
      sepia: 'Sepia',
      vivid: 'Vivid',
      warm: 'Warm',
      cool: 'Cool',
      fade: 'Fade',
      goldenNight: 'Golden night',
      highSaturation: 'High saturation',
      tealOrange: 'Teal & orange',
      lasVegas: 'Las Vegas',
      orangeGreen: 'Orange & green',
      goodNight: 'Good night',
    },
  },
}

export type WebStrings = typeof enWeb
