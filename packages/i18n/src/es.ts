import type { Strings } from './en.ts'
import { esAudioMix } from './es-audio-mix.ts'
import { esBrand } from './es-brand.ts'
import { esCompress } from './es-compress.ts'
import { esEditing } from './es-editing.ts'
import { esExport } from './es-export.ts'
import { esFeedback } from './es-feedback.ts'
import { esHome } from './es-home.ts'
import { esRecorder } from './es-recorder.ts'
import { esStoryboard } from './es-storyboard.ts'
import { esTemplates } from './es-templates.ts'
import { esTextDesigns } from './es-text-designs.ts'
import { esText } from './es-text.ts'
import { esTranscript } from './es-transcript.ts'
import { esTransfer } from './es-transfer.ts'
import { esVisual } from './es-visual.ts'

export const es: Strings = {
  ...esHome,
  ...esTemplates,
  ...esBrand,
  ...esEditing,
  ...esText,
  ...esTextDesigns,
  ...esVisual,
  ...esStoryboard,
  projectFile: {
    packing: (percent) => `Preparando el proyecto… ${percent}%`,
    importing: (percent) => `Importando… ${percent}%`,
    shareTitle: 'Compartir proyecto',
    largeTitle: 'Proyecto grande',
    largeMessage: (size) =>
      `Este proyecto y sus archivos ocupan ${size}. Compartirlo puede tardar y usar mucho espacio.`,
    shareAnyway: 'Compartir',
    shareFailed: 'No se pudo compartir el proyecto',
    importFailed: 'No se pudo importar el proyecto',
    shareError: 'Algo salió mal al preparar el proyecto. Inténtalo de nuevo.',
    importUnreadable:
      'Trimo no pudo leer este archivo. Comprueba que terminó de descargarse e inténtalo de nuevo.',
    noSpace:
      'No hay suficiente espacio libre. Libera espacio e inténtalo de nuevo.',
    notAProject: 'Este archivo no es un proyecto de Trimo.',
    corrupt: 'Este archivo de proyecto está dañado y no se pudo importar.',
    fromNewerVersion:
      'Este proyecto se creó con una versión más reciente de Trimo. Actualiza la app para importarlo.',
  },
  ...esTransfer,
  relativeDate: {
    justNow: 'Justo ahora',
    minutesAgo: (minutes) => `Hace ${minutes} min`,
    hoursAgo: (hours) => `Hace ${hours} h`,
    yesterday: 'Ayer',
    daysAgo: (days) => `Hace ${days} días`,
  },
  ...esRecorder,
  ...esCompress,
  ...esAudioMix,
  ...esExport,
  ...esFeedback,
  ...esTranscript,
}
