import type { WebVisualStrings } from './en-web-visual.ts'

export const esWebVisual: WebVisualStrings = {
  hsl: {
    title: 'HSL',
    band: 'Gama de color',
    hue: 'Tono',
    saturation: 'Saturación',
    lightness: 'Luminosidad',
    bands: {
      red: 'Rojo',
      orange: 'Naranja',
      yellow: 'Amarillo',
      green: 'Verde',
      cyan: 'Cian',
      blue: 'Azul',
      purple: 'Violeta',
      magenta: 'Magenta',
    },
    presets: { coast: 'Costa', sunset: 'Atardecer', monoRed: 'Solo rojo' },
    hint: 'Elige un color o prueba un estilo. Cada muestra tiene el color original a la izquierda y el resultado a la derecha.',
    apply: 'Aplicar HSL',
    resetBand: 'Borrar gama',
    discard: 'Descartar cambios',
    remove: 'Quitar HSL',
    before: 'Ver antes',
    after: 'Ver después',
    replace:
      'Al aplicar HSL se reemplaza el filtro o LUT actual del clip y se conservan sus ajustes.',
    saveHint:
      'Se guarda como LUT reutilizable en el proyecto. Al aplicar, su intensidad queda al 100 %.',
    preview:
      'Vista previa. Aplica los cambios para incluirlos en la exportación.',
    original: 'Viendo el clip guardado.',
    loading: 'Preparando colores…',
    saving: 'Guardando colores…',
    saved: 'HSL aplicado',
    failed:
      'No se pudieron preparar los colores. Cambia un ajuste para reintentar.',
  },
  webVisual: {
    positionX: 'Posición X',
    positionY: 'Posición Y',
    scale: 'Escala',
    rotation: 'Rotación',
    previewEditor:
      'Vista previa. Haz clic en un elemento para seleccionarlo, arrástralo para moverlo, arrastra su esquina para cambiar su tamaño y girarlo, y usa las flechas para desplazarlo.',
    customColor: 'Color personalizado',
    copyPresetLink: 'Copiar enlace para compartir',
    presetLinkCopied:
      'Enlace copiado. Cualquiera con Trimo puede añadir este filtro.',
    importPresetLink: 'Añadir desde un enlace',
    presetLink: 'Enlace del filtro',
    filterBrowser: 'Categorías de filtros',
  },
}
