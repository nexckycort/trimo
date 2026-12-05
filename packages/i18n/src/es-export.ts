import type { ExportStrings } from './en-export.ts'

export const esExport: ExportStrings = {
  export: {
    title: 'Exportar',
    settings: (value) => `Ajustes de exportación, ${value}`,
    audio: 'Audio',
    audioOnly: 'Solo audio',
    audioOnlyHint: 'Un archivo M4A, sin video',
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
    audioSummary: (estimate) =>
      `M4A · Tamaño estimado del archivo: ${estimate}`,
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
    tryAgain: 'Reintentar',
  },
}
