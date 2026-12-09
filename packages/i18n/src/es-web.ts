import type { WebStrings } from './en-web.ts'

export const esWeb: WebStrings = {
  webExport: {
    elapsed: (time) => `Transcurrido ${time}`,
    remaining: (time) => `Restante ${time}`,
    cancelling: 'Cancelando…',
    ready: 'Exportación completa',
    save: 'Guardar como…',
    download: 'Descargar',
    saved: 'Archivo guardado',
    downloading: 'Descarga iniciada',
    saveFailed: 'No se pudo guardar la exportación',
    unsupported: 'Tu navegador no puede codificar con estos ajustes.',
    opusWarning:
      'Este navegador exporta audio Opus porque no puede codificar AAC. Es posible que algunos celulares o aplicaciones no reproduzcan el archivo.',
    audioSummary: (format, estimate) =>
      `${format} · Tamaño estimado del archivo: ${estimate}`,
  },
  webCompress: {
    choose: 'Elegir videos',
    queue: 'Videos por comprimir',
    waiting: 'En espera',
    cancelled: 'Cancelado',
    failed: 'No se pudo comprimir',
    cancelOne: (name) => `Cancelar ${name}`,
    cancelAll: 'Cancelar todo',
    saveOne: (name) => `Guardar ${name}`,
    savedOne: 'Guardado',
  },
  webBrand: {
    failed: 'No se pudo actualizar el kit de marca.',
  },
  web: {
    unsupportedTitle: 'Abre Trimo en Chrome o Edge',
    unsupportedBody:
      'El editor web necesita WebCodecs y WebGPU, que por ahora solo admiten Chrome y Edge en una computadora.',
    isolationTitle: 'Trimo no pudo iniciar',
    isolationBody:
      'Esta página se cargó sin aislamiento entre orígenes, que el editor necesita para procesar video. Recárgala y, si sigue pasando, avísanos.',
    gpuTitle: 'Trimo no encontró una tarjeta gráfica',
    gpuBody:
      'El editor necesita WebGPU con aceleración de hardware. Activa «Usar aceleración gráfica» en la configuración de tu navegador y recarga; en Brave y Chrome puedes revisar brave://gpu o chrome://gpu. Si sigue igual, abre Trimo en Chrome o Edge.',
    engineFailed: 'La vista previa tuvo un problema',
    emptyBody:
      'Crea un proyecto y luego agrega videos y fotos desde tu computadora.',
    untitled: 'Proyecto sin título',
    backToProjects: 'Volver a mis videos',
    preview: 'Vista previa',
    tools: 'Herramientas',
    timeline: 'Línea de tiempo',
    playhead: 'Posición del cabezal',
    duration: 'Duración',
    fullscreen: 'Pantalla completa',
    exitFullscreen: 'Salir de pantalla completa',
    filterKinds: {
      mono: 'B/N',
      sepia: 'Sepia',
      vivid: 'Vívido',
      warm: 'Cálido',
      cool: 'Frío',
      fade: 'Desvanecido',
      goldenNight: 'Dorado de noche',
      highSaturation: 'Saturación alta',
      tealOrange: 'Azul anaranjado',
      lasVegas: 'Las Vegas',
      orangeGreen: 'Naranja verde',
      goodNight: 'Buenas noches',
    },
  },
}
