export const enWebArchive = {
  archive: {
    export: 'Export project…',
    exporting: (percent: number) => `Exporting the project… ${percent}%`,
    exported: (name: string) => `Exported ${name}`,
    exportFailed:
      'Could not export the project. Check that there is free space and try again.',
    importing: 'Importing the project…',
    importFailed: 'Could not import the project',
    notAProject: 'This file is not a Trimo project.',
    corrupt: 'This project file is damaged and could not be imported.',
    fromNewerVersion:
      'This project was made with a newer version of Trimo. Reload the page to update it, then import it again.',
    noSpace:
      'There is not enough free space. Free up some disk space and try again.',
    dropTitle: 'Drop videos, photos or a .trimo project',
  },
}

export type WebArchiveStrings = typeof enWebArchive
