import type { WebToolsStrings } from './en-web-tools.ts'

export const esWebTools: WebToolsStrings = {
  webTranscript: {
    hint: 'Selecciona palabras o usa Mayús + clic para cortar el video y el audio. Los subtítulos que abarcan el corte se acortan.',
    local:
      'La voz se procesa en este dispositivo. La primera vez hay que descargar el modelo.',
  },
  webChapters: {
    downloadFile: 'Descargar .txt',
    copyYouTube: 'Copiar texto para YouTube',
    copied: 'Texto copiado. Pégalo en la descripción del video.',
    copyError: 'No se pudieron copiar los capítulos.',
  },
  webTools: {
    inspector: 'Inspector',
    inspectorEmpty:
      'Selecciona un clip en la línea de tiempo y elige una herramienta para ver sus ajustes aquí.',
    shortcut: (keys: string) => `Atajo: ${keys}`,
    freezing: 'Capturando el fotograma…',
    reversing: (percent: number) => `Invirtiendo el clip… ${percent}%`,
  },
}
