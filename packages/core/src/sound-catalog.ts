import type { Asset } from './project.ts'

export const SOUND_CATEGORIES = [
  'pop',
  'whoosh',
  'glitter',
  'click',
  'typing',
  'other',
] as const
export type SoundCategory = (typeof SOUND_CATEGORIES)[number]

export const SOUND_EFFECTS = [
  { id: 'pop-soft', category: 'pop', durationUs: 300_000 },
  { id: 'pop-bubble', category: 'pop', durationUs: 400_000 },
  { id: 'pop-tap', category: 'pop', durationUs: 300_000 },
  { id: 'pop-cork', category: 'pop', durationUs: 450_000 },
  { id: 'whoosh-soft', category: 'whoosh', durationUs: 1_030_000 },
  { id: 'whoosh-fast', category: 'whoosh', durationUs: 460_000 },
  { id: 'whoosh-transition', category: 'whoosh', durationUs: 910_000 },
  { id: 'whoosh-swoosh', category: 'whoosh', durationUs: 460_000 },
  { id: 'glitter-twinkle', category: 'glitter', durationUs: 1_300_000 },
  { id: 'glitter-sparkle', category: 'glitter', durationUs: 1_400_000 },
  { id: 'glitter-bells', category: 'glitter', durationUs: 1_900_000 },
  { id: 'glitter-magic', category: 'glitter', durationUs: 2_200_000 },
  { id: 'click-digital', category: 'click', durationUs: 250_000 },
  { id: 'click-button', category: 'click', durationUs: 350_000 },
  { id: 'click-camera', category: 'click', durationUs: 350_000 },
  { id: 'click-mouse', category: 'click', durationUs: 300_000 },
  { id: 'typing-mechanical', category: 'typing', durationUs: 2_600_000 },
  { id: 'typing-soft', category: 'typing', durationUs: 2_600_000 },
  { id: 'typing-typewriter', category: 'typing', durationUs: 2_600_000 },
  { id: 'typing-key', category: 'typing', durationUs: 400_000 },
  { id: 'typing-return', category: 'typing', durationUs: 1_400_000 },
  { id: 'ding', category: 'other', durationUs: 1_200_000 },
  { id: 'notification', category: 'other', durationUs: 1_100_000 },
  { id: 'shutter', category: 'other', durationUs: 350_000 },
  { id: 'transition-riser', category: 'other', durationUs: 1_300_000 },
  { id: 'impact-soft', category: 'other', durationUs: 700_000 },
  { id: 'bell-counter', category: 'other', durationUs: 1_200_000 },
] as const satisfies readonly {
  id: string
  category: SoundCategory
  durationUs: number
}[]

export type SoundEffect = (typeof SOUND_EFFECTS)[number]
export type SoundEffectId = SoundEffect['id']

export const soundAsset = (sound: SoundEffect, uri: string): Asset => ({
  id: `sound-${sound.id}`,
  uri,
  kind: 'audio',
  durationUs: sound.durationUs,
  width: 0,
  height: 0,
})
