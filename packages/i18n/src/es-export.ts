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
    frameRate: 'Fotogramas',
    fps: (fps) => `${fps} fps`,
    frameRateHints: {
      film: 'Aspecto de cine',
      standard: 'Estándar para la mayoría de videos',
      smooth: 'Movimiento más fluido, archivo más grande',
    },
    codec: 'Códec',
    codecs: {
      h264: 'H.264, el más compatible',
      hevc: 'HEVC, archivos más pequeños',
    },
    quality: 'Calidad',
    qualities: {
      smaller: 'Menor',
      recommended: 'Recomendada',
      higher: 'Mayor',
    },
    bitrate: (megabits) => `${megabits} Mbps`,
    videoSummary: (size, estimate) =>
      `${size} · Tamaño estimado del archivo: ${estimate}`,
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
    formatHints: {
      video: 'Video H.264 o HEVC con sonido',
      gif: 'Sin sonido y en bucle, para chats y documentos',
      audio: 'El sonido mezclado, sin video',
      fcpxml:
        'La línea de tiempo para Final Cut Pro y DaVinci Resolve, sin los archivos de medios',
    },
    audioContainer: 'Formato de audio',
    audioContainers: { m4a: 'M4A', wav: 'WAV' },
    audioContainerHints: {
      m4a: 'AAC comprimido, archivo pequeño',
      wav: 'Sin comprimir, estéreo de 16 bits a 48 kHz',
    },
    loudness: 'Volumen',
    loudnessOptions: {
      off: 'No',
      streaming: '−14',
      podcast: '−16',
      broadcast: '−23',
    },
    loudnessHints: {
      off: 'Mantiene el volumen que mezclaste',
      streaming: 'Streaming, −14 LUFS, picos por debajo de −1 dBTP',
      podcast: 'Podcast, −16 LUFS, picos por debajo de −1 dBTP',
      broadcast: 'Emisión, −23 LUFS, picos por debajo de −1 dBTP',
    },
    loudnessResult: (lufs) => `Volumen ${lufs} LUFS`,
    sizeLimit: 'Tamaño máximo',
    sizeLimitOptions: { none: 'Sin límite', custom: 'Otro' },
    sizeLimitPreset: (megabytes) => `${megabytes} MB`,
    sizeLimitCustom: 'Límite en MB',
    sizeLimitHint: 'Baja la calidad para que quepa',
    sizeLimitNone: 'Usa la calidad que elegiste',
    sizeLimitTooSmall: (size) =>
      `Demasiado pequeño para todo el video. El archivo más pequeño pesa unos ${size}.`,
    gifWidth: 'Ancho',
    gifWidthOption: (width) => `${width} px`,
    gifHint:
      'Los GIF grandes crecen rápido: elige un ancho o unos fotogramas menores',
    gifTooLong: (seconds) =>
      `Un GIF de este tamaño puede durar como máximo ${seconds} segundos. Acorta el proyecto o elige un tamaño menor.`,
    watermark: 'Marca de agua de Trimo',
    watermarkHint: 'El nombre en una esquina, pequeño',
    watermarkEdge: 'Altura de la marca de agua',
    watermarkSide: 'Lado de la marca de agua',
    watermarkPlaces: {
      top: 'Arriba',
      bottom: 'Abajo',
      left: 'Izquierda',
      right: 'Derecha',
    },
    outro: 'Cierre de Trimo',
    outroHint: 'Dos segundos con el logo después de tu video',
    subtitles: 'Guardar también los subtítulos',
    subtitlesHint: 'Un archivo aparte con los subtítulos',
    subtitlesNone: 'Este proyecto no tiene subtítulos',
    subtitleFormat: 'Formato de subtítulos',
    subtitleFormats: { srt: 'SRT', vtt: 'VTT', both: 'Ambos' },
    fcpxmlNote:
      'Los archivos de medios no se incluyen. Final Cut Pro y DaVinci Resolve te piden volver a vincularlos.',
    summary: (format, estimate) =>
      `${format} · Tamaño estimado del archivo: ${estimate}`,
    savedGif: 'GIF guardado en la galería',
    fcpxmlReady: 'Tu línea de tiempo está lista',
    shareFile: (extension) => `Compartir .${extension}`,
    shareGifTitle: 'Compartir GIF',
    shareFcpxmlTitle: 'Compartir línea de tiempo',
    shareSubtitlesTitle: 'Compartir subtítulos',
    tryAgain: 'Reintentar',
    lowerResolution: (label) =>
      `Puede que este teléfono no soporte ${label}. Prueba una resolución menor.`,
    exportAt: (label) => `Exportar en ${label}`,
  },
}
