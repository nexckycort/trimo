import type { WebTemplatesStrings } from './en-web-templates.ts'

export const esWebTemplates: WebTemplatesStrings = {
  webTemplates: {
    listLabel: 'Plantillas',
    use: (name) => `Usar ${name}`,
    pickSlot: (index, duration) =>
      `Elegir el archivo del espacio ${index}, ${duration}`,
    createFailed: 'No se pudo crear el proyecto. Inténtalo de nuevo.',
    tabs: 'Partes de la plantilla',
    slotsLabel: 'Espacios',
  },
}
