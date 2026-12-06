export const enWebTools = {
  webTools: {
    inspector: 'Inspector',
    inspectorEmpty:
      'Select a clip on the timeline, then pick a tool to see its settings here.',
    shortcut: (keys: string) => `Shortcut: ${keys}`,
    freezing: 'Capturing the frame…',
    reversing: (percent: number) => `Reversing the clip… ${percent}%`,
  },
}

export type WebToolsStrings = typeof enWebTools
