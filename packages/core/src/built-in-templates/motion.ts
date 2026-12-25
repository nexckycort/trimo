import { CLIP_TRANSFORM, type Keyframe, type Transform } from '../project.ts'

export type ClipMove = (lengthUs: number) => Keyframe[]

const HIT_US = 240_000

const at = (
  offsetUs: number,
  easing: Keyframe['easing'],
  transform: Partial<Transform>
): Keyframe => ({
  offsetUs,
  easing,
  transform: { ...CLIP_TRANSFORM, ...transform },
})

export const drift: ClipMove = (lengthUs) => [
  at(0, 'linear', { scale: 1 }),
  at(lengthUs, 'linear', { scale: 1.14 }),
]

export const pull: ClipMove = (lengthUs) => [
  at(0, 'easeOut', { scale: 1.32 }),
  at(lengthUs, 'linear', { scale: 1.02 }),
]

export const surge: ClipMove = (lengthUs) => [
  at(0, 'easeIn', { scale: 1.02 }),
  at(lengthUs, 'linear', { scale: 1.45 }),
]

export const punch: ClipMove = (lengthUs) => [
  at(0, 'easeOut', { scale: 1.34 }),
  at(HIT_US, 'linear', { scale: 1.05 }),
  at(lengthUs, 'linear', { scale: 1.11 }),
]

export const whip =
  (side: 1 | -1): ClipMove =>
  (lengthUs) => [
    at(0, 'easeOut', { scale: 1.32, x: 0.5 + side * 0.15 }),
    at(HIT_US, 'linear', { scale: 1.16 }),
    at(lengthUs, 'linear', { scale: 1.1 }),
  ]

export const tilt =
  (side: 1 | -1): ClipMove =>
  (lengthUs) => [
    at(0, 'easeOut', { scale: 1.42, rotation: side * 6 }),
    at(HIT_US, 'linear', { scale: 1.08 }),
    at(lengthUs, 'linear', { scale: 1.13 }),
  ]
