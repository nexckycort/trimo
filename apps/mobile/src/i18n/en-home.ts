export const enHome = {
  tabs: {
    videos: 'Videos',
    brand: 'Brand',
    settings: 'Settings',
  },
  projects: {
    title: 'My videos',
    newProject: 'New project',
    emptyTitle: 'Create your first video',
    emptyBody: 'Pick clips and photos from your gallery to start editing.',
    openHint: 'Opens the project. Long press for more options.',
    moreOptions: (name: string) => `More options for ${name}`,
    clipCount: (count: number) => (count === 1 ? '1 clip' : `${count} clips`),
    rename: 'Rename',
    renameTitle: 'Rename project',
    nameLabel: 'Name',
    deleteTitle: 'Delete project?',
    deleteMessage:
      'Its imported videos will be removed from Trimo. Originals in your gallery are kept.',
    share: 'Share project…',
    importProject: 'Import project',
    search: 'Search videos…',
    searchLabel: 'Search videos',
    clearSearch: 'Clear search',
    noResults: (query: string) => `No videos match “${query}”`,
    sort: 'Sort videos',
    sortBy: {
      recent: 'Most recent',
      name: 'Name',
      duration: 'Duration',
    },
  },
  settings: {
    title: 'Settings',
    tagline: 'Free, open-source video editor.',
    version: (version: string) => `Version ${version}`,
    privacy: 'Privacy policy',
    website: 'Website',
    contact: 'Contact',
    preferences: 'Preferences',
    language: 'Language',
    languageHint: 'Trimo restarts to apply it.',
    theme: 'Theme',
    themes: { system: 'System', light: 'Light', dark: 'Dark' },
  },
}

export type HomeStrings = typeof enHome
