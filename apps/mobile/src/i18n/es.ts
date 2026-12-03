import type { Strings } from './en'

export const es: Strings = {
  common: {
    cancel: 'Cancelar',
    close: 'Cerrar',
    delete: 'Eliminar',
    save: 'Guardar',
  },
  projects: {
    newProject: 'Nuevo proyecto',
    emptyTitle: 'Crea tu primer video',
    emptyBody: 'Elige clips y fotos de tu galería para empezar a editar.',
    about: 'Acerca de Trimo',
    openHint: 'Abre el proyecto. Mantén presionado para ver más opciones.',
    moreOptions: (name) => `Más opciones de ${name}`,
    clipCount: (count) => (count === 1 ? '1 clip' : `${count} clips`),
    rename: 'Cambiar nombre',
    renameTitle: 'Cambiar nombre',
    deleteTitle: '¿Eliminar el proyecto?',
    deleteMessage:
      'Sus videos importados se borrarán de Trimo. Los originales de tu galería se conservan.',
  },
  relativeDate: {
    justNow: 'Justo ahora',
    minutesAgo: (minutes) => `Hace ${minutes} min`,
    hoursAgo: (hours) => `Hace ${hours} h`,
    yesterday: 'Ayer',
    daysAgo: (days) => `Hace ${days} días`,
  },
  editor: {
    export: 'Exportar',
    play: 'Reproducir',
    pause: 'Pausar',
    undo: 'Deshacer',
    redo: 'Rehacer',
    split: 'Dividir',
    add: 'Agregar',
    missing: 'Este proyecto ya no existe.',
    corrupt: 'El archivo de este proyecto está dañado y no se pudo abrir.',
    fromNewerVersion:
      'Este proyecto se guardó con una versión más nueva de Trimo. Actualiza la app para abrirlo.',
  },
  export: {
    title: 'Exportar',
    estimate: (size) => `Aprox. ${size}`,
    exporting: (percent) => `Exportando… ${percent}%`,
    keepOpen: 'Mantén Trimo abierto hasta que termine la exportación.',
    saved: 'Guardado en la galería',
    share: 'Compartir',
    shareTitle: 'Compartir video',
    shareFailed: 'No se pudo compartir el video',
    done: 'Listo',
    failed: 'No se pudo exportar',
    tryAgain: 'Reintentar',
  },
  about: {
    tagline: 'Editor de video gratis y de código abierto',
    version: (version) => `Versión ${version}`,
    privacy: 'Política de privacidad',
    website: 'Sitio web',
    contact: 'Contacto',
  },
}
