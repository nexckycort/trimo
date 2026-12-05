export const enWebMedia = {
  media: {
    add: 'Add media',
    dropTitle: 'Drop to add to your project',
    adding: (count: number) =>
      count === 1 ? 'Adding 1 file…' : `Adding ${count} files…`,
    unsupported: (names: string) => `Trimo can't open ${names}`,
    unsupportedHint:
      'Try an MP4, MOV or WebM video, a JPEG, PNG or WebP photo, or an MP3, M4A or WAV audio file.',
    copyFailed:
      'The media could not be added. Free up some disk space and try again.',
  },
}

export type WebMediaStrings = typeof enWebMedia
