export const getCapabilities = (gpu: boolean) => ({
  fonts: [],
  stickers: [],
  exportFormats: ['video/mp4'],
  gpu,
  limits: {},
})
