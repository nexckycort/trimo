import type { WebToolsStrings } from './en-web-tools.ts'

export const esWebTools: WebToolsStrings = {
  webTools: {
    inspector: 'Inspector',
    inspectorEmpty:
      'Selecciona un clip en la línea de tiempo y elige una herramienta para ver sus ajustes aquí.',
    shortcut: (keys: string) => `Atajo: ${keys}`,
    freezing: 'Capturando el fotograma…',
    reversing: (percent: number) => `Invirtiendo el clip… ${percent}%`,
  },
}
