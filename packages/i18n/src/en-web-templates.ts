export const enWebTemplates = {
  webTemplates: {
    listLabel: 'Templates',
    use: (name: string) => `Use ${name}`,
    pickSlot: (index: number, duration: string) =>
      `Pick media for slot ${index}, ${duration}`,
    createFailed: 'The project could not be created. Try again.',
    tabs: 'Template parts',
    slotsLabel: 'Slots',
  },
}

export type WebTemplatesStrings = typeof enWebTemplates
