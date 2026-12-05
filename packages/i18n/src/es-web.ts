import type { WebStrings } from './en-web.ts'

export const esWeb: WebStrings = {
  web: {
    unsupportedTitle: 'Abre Trimo en Chrome o Edge',
    unsupportedBody:
      'El editor web necesita WebCodecs y WebGPU, que por ahora solo admiten Chrome y Edge en una computadora.',
    isolationTitle: 'Trimo no pudo iniciar',
    isolationBody:
      'Esta página se cargó sin aislamiento entre orígenes, que el editor necesita para procesar video. Recárgala y, si sigue pasando, avísanos.',
    emptyBody:
      'Crea un proyecto y luego agrega videos y fotos desde tu computadora.',
    untitled: 'Proyecto sin título',
    backToProjects: 'Volver a mis videos',
    preview: 'Vista previa',
    tools: 'Herramientas',
    timeline: 'Línea de tiempo',
    filterKinds: {
      mono: 'B/N',
      sepia: 'Sepia',
      vivid: 'Vívido',
      warm: 'Cálido',
      cool: 'Frío',
      fade: 'Desvanecido',
    },
  },
}
