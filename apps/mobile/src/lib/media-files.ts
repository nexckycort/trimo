export const isVideoFile = (uri: string) => /\.(mp4|m4v|mov|3gp)$/i.test(uri)

export const isMediaFile = (uri: string) =>
  isVideoFile(uri) || /\.(jpe?g|png|heic|heif)$/i.test(uri)
