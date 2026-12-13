export const enWebTemplates = {
  webTemplates: {
    listLabel: 'Templates',
    use: (name: string) => `Use ${name}`,
    emptyHint:
      'Open a project’s options (⋯) and choose “Save as template”. Then use it to swap only the media.',
    pickSlot: (index: number, duration: string) =>
      `Pick media for slot ${index}, ${duration}`,
    creating: 'Creating the project…',
    createFailed: 'The project could not be created. Try again.',
    tabs: 'Template parts',
    editText: 'Edit text',
    slotsLabel: 'Slots',
  },
}

export type WebTemplatesStrings = typeof enWebTemplates
