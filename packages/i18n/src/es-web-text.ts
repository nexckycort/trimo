import type { WebTextStrings } from './en-web-text.ts'

export const esWebText: WebTextStrings = {
  webText: {
    saveHint: (keys) => `${keys} guarda, Esc deshace tus cambios`,
    color: 'Color',
    customColor: 'Color personalizado',
    strokeColor: 'Color del contorno',
    noWords: 'Escribe algún texto primero.',
  },
  webCaptions: {
    auto: 'Auto',
    autoLabel: 'Detectar el idioma automáticamente',
    model: 'Modelo de voz',
    modelInfo: (size) => `Whisper base · ${size}`,
    privacy:
      'Los subtítulos se crean en tu navegador. Tu audio nunca sale de esta computadora.',
    download: (size) => `Descargar modelo (${size})`,
    downloading: 'Descargando el modelo de voz…',
    downloadFailed:
      'No se pudo descargar el modelo de voz. Revisa tu conexión e inténtalo de nuevo.',
    saved: 'Guardado en esta computadora',
    removeModel: 'Quitar modelo',
    checking: 'Comprobando el modelo de voz…',
    importFile: 'Importar .srt o .vtt',
    imported: (count) =>
      count === 1 ? '1 subtítulo importado' : `${count} subtítulos importados`,
    importFailed: 'Este archivo no tiene subtítulos que Trimo pueda leer.',
    fileTooLarge: 'Elige un archivo de subtítulos de 1 MiB o menos.',
    timelineChanged:
      'Los clips cambiaron durante la transcripción. Vuelve a generar los subtítulos.',
    noSources:
      'Los subtítulos escuchan los clips de video a velocidad normal y con sonido.',
  },
}
