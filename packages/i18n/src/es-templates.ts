import type { TemplateStrings } from './en-templates.ts'

export const esTemplates: TemplateStrings = {
  templates: {
    title: 'Plantillas',
    emptyTitle: 'Todavía no tienes plantillas',
    emptyHint:
      'Abre las opciones (…) de un video en Videos y toca “Guardar como plantilla”. Luego úsala para cambiar solo los videos.',
    saveAsTemplate: 'Guardar como plantilla',
    saved: (name) => `Guardada como “${name}”`,
    saveFailed: 'No se pudo guardar la plantilla',
    defaultName: (project) => `Plantilla · ${project}`,
    openHint:
      'Elige tus videos para usarla. Mantén presionado para ver más opciones.',
    moreOptions: (name) => `Más opciones de ${name}`,
    slotCount: (count) => (count === 1 ? '1 video' : `${count} videos`),
    renameTitle: 'Cambiar nombre',
    deleteTitle: '¿Eliminar la plantilla?',
    deleteMessage: 'Los videos que hiciste con ella se conservan.',
    use: 'Usar plantilla',
    pickHint:
      'Tus videos llenan los espacios en orden. Toca uno para cambiarlo.',
    select: (count) =>
      count === 1 ? 'Seleccionar 1 elemento' : `Seleccionar ${count} elementos`,
    next: 'Siguiente',
    slot: (index, duration) => `Espacio ${index}, ${duration}`,
    tooShort: (duration) =>
      `Muy corto: este espacio necesita un video de al menos ${duration}, o una foto.`,
    someTooShort:
      'Algunos videos son más cortos que su espacio. Elige otros más largos, o fotos.',
    video: 'Video',
    audio: 'Audio',
    text: 'Texto',
    trim: 'Recortar',
    trimTitle: 'Elige la parte que se ve',
    trimPhoto: 'Una foto llena todo el espacio.',
    reframeHint: 'Arrastra la imagen para elegir qué parte se ve.',
    reframe: 'Posición de la imagen',
    swapHint:
      'Mantén presionado un espacio y arrástralo a otro para intercambiarlos.',
    moveBack: 'Mover al espacio anterior',
    moveForward: 'Mover al espacio siguiente',
    original: 'Original',
    replaceMusic: 'Sustituir',
    musicTooShort: (duration) =>
      `Esta canción es muy corta: la música aquí dura ${duration}.`,
    noMusic: 'Esta plantilla no tiene música.',
    noTexts: 'Esta plantilla no tiene texto.',
    music: (index) => `Música ${index}`,
    missing: 'Esta plantilla ya no existe.',
    corrupt: 'El archivo de esta plantilla está dañado.',
    fromNewerVersion:
      'Esta plantilla se hizo con una versión más nueva de Trimo. Actualiza la app para usarla.',
    explore: 'Explorar',
    mine: 'Mis plantillas',
    forYou: 'Para ti',
    deleteText: (text) => `Eliminar “${text}”`,
    fromFile: 'Archivo de audio',
    fromVideo: 'Sacar de un video',
    drafts: 'Continuar editando',
    nestedPhotos: {
      name: '2026, foto a foto',
      tagline: 'Cada foto termina dentro de la siguiente',
      hint: 'Elige de 3 a 20 fotos: el video se alarga con ellas. De un video se usa una imagen fija.',
      size: '3–20 fotos',
      choose: 'Elegir fotos',
      add: 'Agregar',
      music: 'Elige la canción de tu video.',
      musicLength: (duration) => `Tu canción · ${duration}`,
      musicPart: 'Arrastra para elegir la parte que suena',
      chooseMusic: 'Elegir música',
      changeMusic: 'Cambiar',
      removeMusic: 'Quitar',
      words: { left: 'mi 2026', right: 'en fotos' },
    },
    yearEnd: {
      name: 'Así fue mi 2026',
      tagline: 'Tu año, al ritmo de la música',
      hint: 'Elige fotos y videos: se repiten hasta llenar todos los espacios. Toca uno para cambiarlo.',
      words: {
        rewind: 'rebobinando 2026…',
        remember: '¿te acuerdas?',
        verbs: ['REÍMOS', 'VIAJAMOS', 'BAILAMOS', 'AMAMOS'],
        thanks: 'gracias por\nestar aquí',
      },
    },
  },
}
