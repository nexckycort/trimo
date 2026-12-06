import type { EditingStrings } from './en-editing.ts'

export const esEditing: EditingStrings = {
  common: {
    cancel: 'Cancelar',
    close: 'Cerrar',
    delete: 'Eliminar',
    save: 'Guardar',
    back: 'Atrás',
    done: 'Listo',
    loading: 'Cargando…',
  },
  editor: {
    export: 'Exportar',
    play: 'Reproducir',
    pause: 'Pausar',
    undo: 'Deshacer',
    redo: 'Rehacer',
    split: 'Dividir',
    add: 'Agregar',
    edit: 'Editar',
    missing: 'Este proyecto ya no existe.',
    corrupt: 'El archivo de este proyecto está dañado y no se pudo abrir.',
    fromNewerVersion:
      'Este proyecto se guardó con una versión más nueva de Trimo. Actualiza la app para abrirlo.',
    previewFailed:
      'No se pudo mostrar la vista previa. Actualiza Trimo a la última versión.',
    previewProblem:
      'No se pudo cargar parte del contenido y no aparece en la vista previa.',
  },
  timing: {
    speed: 'Velocidad',
    presets: 'Velocidades predefinidas',
    reverse: 'Invertir',
    freeze: 'Congelar',
    duplicate: 'Duplicar',
    replace: 'Reemplazar',
    reverseTooLong:
      'Solo se pueden invertir clips de hasta 30 segundos. Divide el clip primero.',
    reverseFailed: 'No se pudo invertir este clip.',
    freezeFailed: 'No se pudo capturar el fotograma.',
  },
  audio: {
    add: 'Audio',
    music: 'Música',
    volume: 'Volumen',
    musicVolume: 'Volumen del audio',
    clipVolume: 'Volumen del clip',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    muteMainTrack: 'Silenciar el audio de los clips',
    unmuteMainTrack: 'Activar el audio de los clips',
    deleteMusic: 'Eliminar audio',
    fade: 'Fundido',
    fadeIn: 'Entrada',
    fadeOut: 'Salida',
    extract: 'Extraer',
  },
  beats: {
    title: 'Ritmo',
    mark: 'Marcar',
    detect: 'Detectar',
    clear: 'Borrar',
    analyzing: 'Buscando el ritmo…',
    failed: 'No se pudo encontrar el ritmo de este audio.',
    noAudio: 'Agrega música para detectar su ritmo.',
  },
}
