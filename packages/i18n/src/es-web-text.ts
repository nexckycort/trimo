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
    batch: {
      tools: 'Edición por lotes de subtítulos',
      replace: 'Buscar y reemplazar',
      sync: 'Desplazar subtítulos',
      find: 'Buscar',
      replacement: 'Reemplazar con',
      wholeWord: 'Palabras completas',
      matchCase: 'Distinguir mayúsculas',
      replaceHelp:
        'Corrige palabras que se repiten en los subtítulos. Los títulos no cambian.',
      replaceCount: (count: number) =>
        count === 1
          ? 'Cambiará 1 subtítulo.'
          : `Cambiarán ${count} subtítulos.`,
      skipCount: (count: number) =>
        count === 1
          ? 'Se conserva 1 subtítulo que quedaría vacío.'
          : `Se conservan ${count} subtítulos que quedarían vacíos.`,
      preview: 'Vista previa de los primeros cambios',
      applyReplacement: 'Aplicar reemplazo',
      offset: 'Desplazamiento (ms)',
      offsetHelp:
        'Usa un número negativo para adelantar los subtítulos o uno positivo para retrasarlos. Se mueven juntos y conservan su duración.',
      atStart:
        'Los subtítulos ya empiezan en 0:00 y no se pueden adelantar más.',
      atEnd:
        'Los subtítulos ya llegan al final del video y no se pueden retrasar más.',
      limited: (offset: string) =>
        `Limitado a ${offset} ms para no salir de la línea de tiempo.`,
      firstCue: (before: string, after: string) =>
        `Primer subtítulo: ${before} → ${after}.`,
      applyShift: 'Aplicar desplazamiento',
    },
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
      'Los subtítulos escuchan los clips de video a velocidad normal y con sonido.',
  },
}
