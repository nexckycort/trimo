import type { WebTemplatesStrings } from './en-web-templates.ts'

export const esWebTemplates: WebTemplatesStrings = {
  webTemplates: {
    listLabel: 'Plantillas',
    use: (name) => `Usar ${name}`,
    emptyHint:
      'Abre las opciones (⋯) de un proyecto y elige “Guardar como plantilla”. Luego úsala para cambiar solo los videos.',
    pickSlot: (index, duration) =>
      `Elegir el archivo del espacio ${index}, ${duration}`,
    creating: 'Creando el proyecto…',
    createFailed: 'No se pudo crear el proyecto. Inténtalo de nuevo.',
    tabs: 'Partes de la plantilla',
    editText: 'Editar texto',
    slotsLabel: 'Espacios',
  },
}
