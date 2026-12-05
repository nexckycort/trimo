export const enWebProjects = {
  webProjects: {
    listLabel: 'Projects',
    open: (name: string) => `Open ${name}`,
    edited: (when: string) => `Edited ${when}`,
    noClips: 'No clips yet',
    duplicate: 'Duplicate',
    copyName: (name: string) => `${name} (copy)`,
    deleteBody:
      'Its imported media and previews will be removed from this browser. The files on your computer are kept.',
    cancel: 'Cancel',
    save: 'Save',
    delete: 'Delete',
    projectMissing: 'This project no longer exists.',
    projectCorrupt: 'This project file is damaged and could not be opened.',
    projectFromNewerVersion:
      'This project was saved by a newer version of Trimo. Reload the page to update it.',
    openElsewhere:
      'This project is open in another tab. Close it there to edit it here.',
    saveFailed:
      'Your changes could not be saved. Free up some disk space and try again.',
  },
}

export type WebProjectsStrings = typeof enWebProjects
