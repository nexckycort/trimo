import type { WebProjectsStrings } from './en-web-projects.ts'

export const esWebProjects: WebProjectsStrings = {
  webProjects: {
    listLabel: 'Proyectos',
    open: (name: string) => `Abrir ${name}`,
    edited: (when: string) => `Editado ${when}`,
    noClips: 'Sin clips todavía',
    duplicate: 'Duplicar',
    copyName: (name: string) => `${name} (copia)`,
    deleteBody:
      'Sus medios importados y vistas previas se borrarán de este navegador. Los archivos de tu computadora se conservan.',
    cancel: 'Cancelar',
    save: 'Guardar',
    delete: 'Eliminar',
    projectMissing: 'Este proyecto ya no existe.',
    projectCorrupt:
      'El archivo de este proyecto está dañado y no se pudo abrir.',
    projectFromNewerVersion:
      'Este proyecto se guardó con una versión más nueva de Trimo. Recarga la página para actualizarla.',
    openElsewhere:
      'Este proyecto está abierto en otra pestaña. Ciérralo allí para editarlo aquí.',
    saveFailed:
      'No se pudieron guardar tus cambios. Libera espacio en el disco e inténtalo de nuevo.',
  },
}
