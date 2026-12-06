export const enWebTools = {
  webTools: {
    inspector: 'Inspector',
    inspectorEmpty:
      'Select a clip on the timeline, then pick a tool to see its settings here.',
    comingSoon: 'Coming soon',
    shortcut: (keys: string) => `Shortcut: ${keys}`,
    freezing: 'Capturing the frame…',
  },
}

export type WebToolsStrings = typeof enWebTools
