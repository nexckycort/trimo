export type SpeechUse = 'captions' | 'transcript'

export const speechSettings = (
  device: { OS: string; Version: string | number },
  locale: string,
  use: SpeechUse
) =>
  JSON.stringify([
    device.OS,
    device.Version,
    locale,
    ...(device.OS === 'android' ? [use, 'paced'] : []),
  ])
