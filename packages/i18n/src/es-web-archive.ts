import type { WebArchiveStrings } from './en-web-archive.ts'

export const esWebArchive: WebArchiveStrings = {
  archive: {
    export: 'Exportar proyecto…',
    exporting: (percent: number) => `Exportando el proyecto… ${percent}%`,
    exported: (name: string) => `Se exportó ${name}`,
    exportFailed:
      'No se pudo exportar el proyecto. Revisa que haya espacio libre e inténtalo de nuevo.',
    importing: 'Importando el proyecto…',
    importFailed: 'No se pudo importar el proyecto',
    notAProject: 'Este archivo no es un proyecto de Trimo.',
    corrupt: 'Este archivo de proyecto está dañado y no se pudo importar.',
    fromNewerVersion:
      'Este proyecto se hizo con una versión más nueva de Trimo. Recarga la página para actualizarla y vuelve a importarlo.',
    noSpace:
      'No hay suficiente espacio libre. Libera espacio en el disco e inténtalo de nuevo.',
    dropTitle: 'Suelta videos, fotos o un proyecto .trimo',
  },
}
