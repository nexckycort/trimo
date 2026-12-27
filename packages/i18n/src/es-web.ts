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
    format: 'Formato',
    formats: {
      video: 'Video (MP4)',
      gif: 'GIF animado',
      audio: 'Solo audio',
      fcpxml: 'XML de Final Cut Pro',
    },
    formatHints: {
      video: 'Video H.264 o HEVC con sonido',
      gif: 'Sin sonido y en bucle, para chats y documentos',
      audio: 'El sonido mezclado, sin video',
      fcpxml:
        'La línea de tiempo para Final Cut Pro y DaVinci Resolve, sin los archivos de medios',
    },
    audioContainer: 'Formato de audio',
    audioContainers: { m4a: 'M4A (AAC)', wav: 'WAV (sin comprimir)' },
    loudness: 'Volumen',
    loudnessOptions: {
      off: 'Desactivado',
      streaming: 'Streaming (−14 LUFS)',
      podcast: 'Podcast (−16 LUFS)',
      broadcast: 'Emisión (−23 LUFS)',
    },
    loudnessHint:
      'Ajusta toda la mezcla al objetivo y mantiene los picos por debajo de −1 dBTP',
    loudnessOff: 'Mantiene el volumen que mezclaste',
    sizeLimit: 'Tamaño máximo del archivo',
    sizeLimitOptions: {
      none: 'Sin límite',
      under10: 'Menos de 10 MB',
      custom: 'Personalizado…',
    },
    sizeLimitCustom: 'Límite en MB',
    sizeLimitHint: 'Baja la calidad para que quepa',
    sizeLimitTooSmall: (size) =>
      `Este límite es demasiado pequeño para todo el video. El archivo más pequeño pesa unos ${size}.`,
    sizeLimitNone: 'Usa la calidad que elegiste',
    gifWidth: 'Ancho',
    gifWidthOption: (width) => `${width} px`,
    gifFrameRate: 'Fotogramas',
    gifHint:
      'Los GIF grandes crecen rápido: elige un ancho o unos fotogramas menores',
    gifTooLong: (seconds) =>
      `Un GIF de este tamaño puede durar como máximo ${seconds} segundos. Acorta el proyecto o elige un tamaño menor.`,
    subtitles: 'Guardar también los subtítulos',
    subtitlesHint: 'Un archivo aparte con los subtítulos, junto al video',
    subtitlesNone: 'Este proyecto no tiene subtítulos',
    subtitleFormat: 'Formato de subtítulos',
    subtitleFormats: {
      srt: 'SubRip (.srt)',
      vtt: 'WebVTT (.vtt)',
      both: 'Ambos',
    },
    fcpxmlNote:
      'Los archivos de medios no se incluyen. Final Cut Pro y DaVinci Resolve te piden volver a vincularlos.',
    summary: (format, estimate) =>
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
  webFeedback: {
    title: 'Comentarios',
    pin: 'Marcar región',
    cancel: 'Cancelar',
    save: 'Añadir comentario',
    placeholder: '¿Qué debería cambiar en este momento?',
    resolved: 'Resuelto',
    reopen: 'Reabrir',
    resolve: 'Resolver',
    copy: 'Copiar para el agente',
    empty: 'Sin comentarios',
    region: 'Arrastra sobre el video para marcar una región',
    close: 'Cerrar',
    at: 'En',
    marked: 'Marcada',
    currentTime: 'Usar instante actual',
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
    missingMedia: (item) => `Falta: ${item}. Haz clic para seleccionar.`,
    emptyBody:
      'Crea un proyecto y luego agrega videos y fotos desde tu computadora.',
    untitled: 'Proyecto sin título',
    backToProjects: 'Volver a mis videos',
    preview: 'Vista previa',
    tools: 'Herramientas',
    timeline: 'Línea de tiempo',
    playhead: 'Posición del cabezal',
    duration: 'Duración',
    spectrum: 'Espectro de audio',
    fullscreen: 'Pantalla completa',
    exitFullscreen: 'Salir de pantalla completa',
  },
}
