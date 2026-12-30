import { Schema } from 'effect'

export const VOICE_FILTERS = [
  'phone',
  'clear',
  'deep',
  'studio',
  'crisp',
  'focus',
  'bright',
  'full',
  'bass',
  'headset',
] as const
export const VoiceFilter = Schema.Literals(VOICE_FILTERS)
export type VoiceFilter = typeof VoiceFilter.Type

export type VoiceProfile = {
  highpass: number
  lowpass: number
  peak: number
  gainDb: number
  drive: number
}

export const voiceProfiles: Record<VoiceFilter, VoiceProfile> = {
  phone: { highpass: 420, lowpass: 3150, peak: 1650, gainDb: 6, drive: 3 },
  clear: { highpass: 115, lowpass: 15500, peak: 3200, gainDb: 4, drive: 0 },
  deep: { highpass: 55, lowpass: 12500, peak: 155, gainDb: 5, drive: 0 },
  studio: { highpass: 75, lowpass: 17500, peak: 390, gainDb: -4, drive: 0 },
  crisp: { highpass: 140, lowpass: 16500, peak: 6100, gainDb: 5, drive: 0 },
  focus: { highpass: 230, lowpass: 6500, peak: 2100, gainDb: 4, drive: 0 },
  bright: { highpass: 95, lowpass: 14500, peak: 4600, gainDb: 6, drive: 0 },
  full: { highpass: 65, lowpass: 10500, peak: 280, gainDb: 4, drive: 0 },
  bass: { highpass: 35, lowpass: 7200, peak: 105, gainDb: 8, drive: 0 },
  headset: { highpass: 280, lowpass: 4500, peak: 2600, gainDb: 5, drive: 1 },
}
