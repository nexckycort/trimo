export const enWeb = {
  web: {
    unsupportedTitle: 'Open Trimo in Chrome or Edge',
    unsupportedBody:
      'The web editor needs WebCodecs and WebGPU, which for now only Chrome and Edge on a computer support.',
    isolationTitle: 'Trimo could not start',
    isolationBody:
      'This page was loaded without cross-origin isolation, which the editor needs to process video. Reload it, and if it keeps happening, let us know.',
    emptyBody:
      'Create a project, then add videos and photos from your computer.',
    untitled: 'Untitled project',
    backToProjects: 'Back to my videos',
    preview: 'Preview',
    tools: 'Tools',
    timeline: 'Timeline',
    filterKinds: {
      mono: 'B&W',
      sepia: 'Sepia',
      vivid: 'Vivid',
      warm: 'Warm',
      cool: 'Cool',
      fade: 'Fade',
    },
  },
}

export type WebStrings = typeof enWeb
