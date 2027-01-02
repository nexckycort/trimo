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
    missingSource:
      'No se pudieron leer todos los archivos. Se conservaron los subtítulos anteriores.',
    removeFailed: 'No se pudo eliminar el modelo.',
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
    timelineChanged:
      'Los clips cambiaron durante la transcripción. Vuelve a generar los subtítulos.',
    noSources:
      'Los subtítulos escuchan los clips de video y las voces con sonido, excepto los clips invertidos.',
  },
}
