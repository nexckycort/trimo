import type { ExportStrings } from './en-export.ts'

export const esExport: ExportStrings = {
  export: {
    temporaryVideo:
      'No se guardó en Fotos. Usa Compartir para guardar el video en Archivos antes de salir.',
    photosPermission:
      'Permite que Trimo añada videos a Fotos desde Ajustes y vuelve a intentarlo.',
    sizeLimitInvalid: 'Ingresa un tamaño entre 0,25 y 4096 MB',
    title: 'Exportar',
    localMissingTitle: 'Faltan archivos del proyecto',
    localMissingMessage:
      'No se encuentra un archivo local. Reemplázalo o quítalo para exportar.',
    missingTitle: 'Falta contenido de tu galería',
    missingMessage: (count) =>
      count === 1
        ? 'Un elemento de este proyecto usa un video o foto que se borró de tu galería. Reemplázalo para exportar.'
        : `${count} elementos de este proyecto usan videos o fotos que se borraron de tu galería. Reemplázalos para exportar.`,
    settings: (value) => `Ajustes de exportación, ${value}`,
    audioOnlyNoAudio: 'Este proyecto no tiene audio',
    audioOnlyNeedsNormalSpeed:
      'No disponible mientras un clip tenga la velocidad cambiada o esté invertido',
    resolution: 'Resolución',
    resolutionHints: {
      smallest: 'El archivo más pequeño, rápido de enviar',
      small: 'Archivo más pequeño, mejor para compartir',
      sharp: 'Nítido en celulares y redes sociales',
      largest: 'El mayor detalle, el archivo más grande',
    },
    frameRate: 'Fotogramas por segundo',
    fps: (fps) => `${fps} FPS`,
    frameRateHints: {
      film: 'Aspecto de cine.',
      standard: 'Movimiento fluido para videos cotidianos.',
      smooth: 'Movimiento más fluido, archivo más grande.',
    },
    codec: 'Códec',
    codecs: {
      h264: 'H.264, el más compatible',
      hevc: 'HEVC, archivos más pequeños',
    },
    codecHints: {
      h264: 'Mayor compatibilidad con dispositivos.',
      hevc: 'Archivos más pequeños. Algunos equipos antiguos no lo abren.',
    },
    quality: 'Calidad',
    qualities: {
      smaller: 'Baja',
      recommended: 'Recomendada',
      higher: 'Alta',
    },
    qualityHints: {
      smaller: 'Archivo más pequeño, con menos detalle.',
      recommended: 'Equilibrio entre calidad y tamaño.',
      higher: 'Más detalle, archivo más grande.',
    },
    bitrate: (megabits) => `${megabits} Mbps`,
    videoSummary: (size, estimate) =>
      `${size} · Tamaño estimado del archivo: ${estimate}`,
    estimatedSize: (estimate) => `Tamaño estimado: ${estimate}`,
    advanced: 'Ajustes avanzados',
    advancedHint: 'Códec, tamaño, audio y subtítulos',
    exporting: (percent) => `Exportando… ${percent}%`,
    keepOpen: 'Mantén Trimo abierto hasta que termine la exportación.',
    saved: 'Guardado en la galería',
    share: 'Compartir',
    shareTitle: 'Compartir video',
    shareFailed: 'No se pudo compartir el video',
    shareAudioTitle: 'Compartir audio',
    savedToDownloads: 'Guardado en Descargas',
    audioReady: 'Tu audio está listo',
    done: 'Listo',
    failed: 'No se pudo exportar',
    format: 'Formato',
    formats: {
      video: 'Video',
      gif: 'GIF',
      audio: 'Audio',
      fcpxml: 'FCPXML',
    },
    formatHints: { audio: 'El sonido mezclado, sin video' },
    audioContainer: 'Formato de audio',
    audioContainers: { m4a: 'M4A', wav: 'WAV' },
    audioContainerHints: {
      m4a: 'AAC comprimido, archivo pequeño.',
      wav: 'Sin comprimir, estéreo de 16 bits a 48 kHz.',
    },
    loudness: 'Normalización de audio',
    loudnessHint: 'Ajusta el volumen según dónde lo publiques.',
    loudnessOptions: {
      off: 'No',
      streaming: '−14',
      podcast: '−16',
      broadcast: '−23',
    },
    loudnessNames: {
      off: 'Original',
      streaming: 'Redes',
      podcast: 'Pódcast',
      broadcast: 'TV',
    },
    loudnessDetails: {
      off: 'Sin ajuste',
      streaming: '−14 LUFS',
      podcast: '−16 LUFS',
      broadcast: '−23 LUFS',
    },
    loudnessResult: (lufs) => `Volumen ${lufs} LUFS`,
    sizeLimit: 'Tamaño máximo del archivo',
    sizeLimitOptions: { none: 'Sin límite', custom: 'Otro' },
    sizeLimitPreset: (megabytes) => `${megabytes} MB`,
    sizeLimitCustom: 'Límite en MB',
    sizeLimitHint: 'Limitar el tamaño puede reducir la calidad.',
    sizeLimitTooSmall: (size) =>
      `Demasiado pequeño para todo el video. El archivo más pequeño pesa unos ${size}.`,
    gifWidth: 'Ancho',
    gifWidthOption: (width) => `${width} px`,
    gifHint:
      'Los GIF grandes crecen rápido: elige un ancho o unos fotogramas menores.',
    gifTooLong: (seconds) =>
      `Un GIF de este tamaño puede durar como máximo ${seconds} segundos. Acorta el proyecto o elige un tamaño menor.`,
    subtitles: 'Exportar subtítulos',
    subtitlesHint: 'Guardar como archivo independiente.',
    subtitlesNone: 'Este proyecto no tiene subtítulos',
    subtitleFormats: { srt: 'SRT (.srt)', vtt: 'WebVTT (.vtt)' },
    fcpxmlNote:
      'Los archivos de medios no se incluyen. Final Cut Pro y DaVinci Resolve te piden volver a vincularlos.',
    savedGif: 'GIF guardado en la galería',
    fcpxmlReady: 'Tu línea de tiempo está lista',
    shareGifTitle: 'Compartir GIF',
    shareFcpxmlTitle: 'Compartir línea de tiempo',
    shareSubtitlesTitle: 'Compartir subtítulos',
    tryAgain: 'Reintentar',
    lowerResolution: (label) =>
      `Puede que este teléfono no soporte ${label}. Prueba una resolución menor.`,
    exportAt: (label) => `Exportar en ${label}`,
  },
}
