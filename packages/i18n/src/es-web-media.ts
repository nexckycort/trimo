import type { WebMediaStrings } from './en-web-media.ts'

export const esWebMedia: WebMediaStrings = {
  media: {
    add: 'Agregar medios',
    dropTitle: 'Suelta para agregar a tu proyecto',
    adding: (count: number) =>
      count === 1 ? 'Agregando 1 archivo…' : `Agregando ${count} archivos…`,
    unsupported: (names: string) => `Trimo no puede abrir ${names}`,
    unsupportedHint:
      'Prueba con un video MP4, MOV o WebM, una foto JPEG, PNG o WebP, o un audio MP3, M4A o WAV.',
    copyFailed:
      'No se pudieron agregar los medios. Libera espacio en el disco e inténtalo de nuevo.',
  },
}
