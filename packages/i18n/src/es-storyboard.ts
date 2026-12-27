import type { StoryboardStrings } from './en-storyboard.ts'

export const esStoryboard: StoryboardStrings = {
  storyboard: {
    readFailed: 'No se pudo leer el guion gráfico. Inténtalo de nuevo.',
    title: 'Storyboard',
    local:
      'El plan se guarda con el proyecto en este dispositivo. Las marcas que copies a la línea de tiempo viajan con el proyecto.',
    preflight:
      'Planifica antes de importar. Abre una toma para definir notas, estado y su posición en el montaje.',
    summary: (filmed: number, edited: number, total: number) =>
      'Rodadas: ' + filmed + ' de ' + total + ' · En montaje: ' + edited,
    add: 'Nueva toma',
    edit: 'Editar',
    all: 'Todas',
    filter: 'Filtrar tomas',
    fieldTitle: 'Título de la toma',
    fieldNotes: 'Notas de rodaje',
    fieldStatus: 'Estado',
    fieldCue: 'Tiempo en el montaje (segundos)',
    cueHint: 'Opcional. Usa el cabezal o escribe un tiempo para más adelante.',
    cueInvalid:
      'Escribe un tiempo válido mayor o igual a cero o deja el campo vacío.',
    emptyTitle: 'Ponle un título a la toma.',
    noCue: 'Sin tiempo',
    outside: 'Fuera de la línea de tiempo',
    invalidSaved:
      'El plan guardado no se puede leer. Trimo no lo ha reemplazado.',
    decimalSeparator: ',',
    reset: 'Restablecer plan',
    resetTitle: '¿Restablecer el plan?',
    resetBody:
      'Se reemplazará el plan guardado por uno vacío. Esta acción no se puede deshacer.',
    cannotSave:
      'No se pudo guardar el plan. Libera espacio de almacenamiento e inténtalo otra vez.',
    unset: 'Quitar tiempo',
    capturePlayhead: 'Usar cabezal',
    jump: 'Ir al tiempo',
    mark: 'Copiar marcas al montaje',
    markers: (count: number) =>
      count === 1 ? 'Se añadió 1 marca.' : 'Se añadieron ' + count + ' marcas.',
    unchanged: 'Ya hay marcas en estos tiempos.',
    noMatches: 'No hay tomas en este estado.',
    up: 'Subir',
    down: 'Bajar',
    deleteTitle: '¿Eliminar esta toma?',
    deleteBody: 'Las marcas que hayas copiado al montaje no se eliminarán.',
    status: { planned: 'Pendiente', filmed: 'Rodada', inCut: 'En montaje' },
  },
}
