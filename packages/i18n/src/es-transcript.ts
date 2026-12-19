import type { TranscriptStrings } from './en-transcript.ts'

export const esTranscript: TranscriptStrings = {
  transcript: {
    title: 'Transcripción',
    hintTouch:
      'Toca palabras; mantén pulsada una para seleccionar el rango desde la última palabra que tocaste. Los subtítulos que abarcan el corte se acortan.',
    unsupported:
      'Elige un clip de video con sonido, a velocidad normal, sin transiciones, fundidos ni animaciones con fotogramas clave.',
    tooLong: (minutes) =>
      `Recorta este clip a ${minutes} minutos o menos antes de transcribirlo.`,
    transcribe: 'Transcribir clip',
    again: 'Transcribir de nuevo',
    cancelled: 'Transcripción cancelada.',
    empty: 'No se encontró voz con marcas de tiempo en este clip.',
    failed:
      'No se pudo transcribir el clip. Comprueba el archivo original e inténtalo de nuevo.',
    busy: 'Transcribiendo el clip…',
    untimed:
      'Esta palabra no tiene una hora de fin fiable y no se puede seleccionar.',
    localDevice: 'La voz se procesa en este dispositivo.',
    selectFillers: (count) => `Seleccionar posibles muletillas (${count})`,
    suggestion: 'Posible muletilla',
    clear: 'Limpiar selección',
    seek: 'Ir a la selección',
    review: 'Revisar corte',
    remove: 'Cortar el video y el audio seleccionados',
    confirm: '¿Cortar estas palabras del video?',
    summary: (count, seconds) =>
      `Palabras seleccionadas: ${count}. Tiempo a quitar: ${seconds} s.`,
    confirmHint:
      'La línea de tiempo cerrará los huecos. El archivo original no se modifica y puedes deshacer el corte en un solo paso.',
    word: (word, time) => `${word}, ${time}`,
    stale:
      'El clip cambió. Vuelve a transcribirlo para actualizar sus marcas de tiempo.',
    speech:
      'Algunas marcas de tiempo se superponen. Incluye las palabras superpuestas o ajusta el corte en la línea de tiempo.',
    tiny: 'La selección dejaría un fragmento de menos de 0,1 s. Cambia la selección o recorta desde la línea de tiempo.',
    whole: 'Esto quitaría el clip entero. Si es lo que quieres, usa Eliminar.',
    layers:
      'Un clip de audio o una superposición empieza dentro del corte. Muévelo o cambia la selección.',
    done: 'Corte aplicado. Puedes deshacerlo.',
  },
}
