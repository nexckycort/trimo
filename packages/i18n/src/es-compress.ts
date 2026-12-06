import type { CompressStrings } from './en-compress.ts'

export const esCompress: CompressStrings = {
  compress: {
    title: 'Comprimir video',
    open: 'Comprimir video',
    target: 'Objetivo',
    presets: {
      whatsapp: 'WhatsApp',
      email: 'Correo',
      high: 'Calidad',
      size: 'Tamaño',
    },
    hints: {
      whatsapp: '720p, se ve bien en el chat',
      email: 'Menos de 25 MB por video',
      high: '1080p, casi igual al original',
      size: 'Elige cuánto quieres que pese cada video',
    },
    maxSize: 'Tamaño máximo por video',
    megabytes: (value) => `${value} MB`,
    selection: (count, size) =>
      count === 1 ? `1 video · ${size}` : `${count} videos · ${size}`,
    estimate: (before, after, percent) =>
      `${before} → unos ${after} (−${percent}%)`,
    tooLong: (size) =>
      `Algún video es muy largo para ese tamaño. Quedará en unos ${size}.`,
    start: 'Comprimir',
    progress: (current, total) => (percent) =>
      total === 1
        ? `Comprimiendo… ${percent}%`
        : `Comprimiendo ${current} de ${total}… ${percent}%`,
    saved: (count) =>
      count === 1
        ? 'Guardado en la galería'
        : `${count} videos guardados en la galería`,
    result: (before, after) => `${before} → ${after}`,
    failed: 'No se pudo comprimir el video',
  },
}
