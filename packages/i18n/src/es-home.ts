import type { HomeStrings } from './en-home.ts'

export const esHome: HomeStrings = {
  tabs: {
    videos: 'Videos',
    brand: 'Marca',
    settings: 'Ajustes',
  },
  projects: {
    title: 'Mis videos',
    newProject: 'Nuevo proyecto',
    emptyTitle: 'Crea tu primer video',
    emptyBody: 'Elige clips y fotos de tu galería para empezar a editar.',
    openHint: 'Abre el proyecto. Mantén presionado para ver más opciones.',
    moreOptions: (name) => `Más opciones de ${name}`,
    clipCount: (count) => (count === 1 ? '1 clip' : `${count} clips`),
    rename: 'Cambiar nombre',
    renameTitle: 'Cambiar nombre',
    nameLabel: 'Nombre',
    deleteTitle: '¿Eliminar el proyecto?',
    deleteMessage:
      'Sus videos importados se borrarán de Trimo. Los originales de tu galería se conservan.',
    share: 'Compartir proyecto…',
    importProject: 'Importar proyecto',
    search: 'Buscar videos…',
    searchLabel: 'Buscar videos',
    clearSearch: 'Borrar búsqueda',
    noResults: (query) => `Ningún video coincide con “${query}”`,
    sort: 'Ordenar videos',
    sortBy: {
      recent: 'Más recientes',
      name: 'Nombre',
      duration: 'Duración',
    },
  },
  settings: {
    title: 'Ajustes',
    tagline: 'Editor de video gratis y de código abierto.',
    version: (version) => `Versión ${version}`,
    privacy: 'Política de privacidad',
    website: 'Sitio web',
    contact: 'Contacto',
    preferences: 'Preferencias',
    language: 'Idioma',
    languageHint: 'Trimo se reinicia para aplicarlo.',
    theme: 'Tema',
    themes: { system: 'Sistema', light: 'Claro', dark: 'Oscuro' },
  },
}
