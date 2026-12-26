import type { ClipEffect, FilterKind } from '../project.ts'
import {
  type ClipMove,
  drift,
  pull,
  punch,
  surge,
  tilt,
  whip,
} from './motion.ts'

export type Shot = {
  beats: number
  move: ClipMove
  effect?: ClipEffect
  filter?: { kind: FilterKind; intensity: number }
}

const memory = { kind: 'mono', intensity: 1 } as const
const bright = { kind: 'vivid', intensity: 0.45 } as const
const golden = { kind: 'goldenNight', intensity: 0.7 } as const

export const REWIND_SHOTS: readonly Shot[] = [
  {
    beats: 4,
    move: drift,
    filter: memory,
    effect: { kind: 'vhs', intensity: 0.6 },
  },
  {
    beats: 2,
    move: punch,
    filter: memory,
    effect: { kind: 'vhs', intensity: 0.75 },
  },
  {
    beats: 2,
    move: surge,
    filter: memory,
    effect: { kind: 'glitch', intensity: 0.8 },
  },
]

export const DROP_SHOTS: readonly Shot[] = [
  {
    beats: 1,
    move: punch,
    filter: bright,
    effect: { kind: 'flash', intensity: 1 },
  },
  { beats: 1, move: whip(1), filter: bright },
  { beats: 2, move: tilt(1), filter: bright },
  { beats: 2, move: whip(-1), filter: bright },
  { beats: 2, move: punch, filter: bright },
  {
    beats: 1,
    move: punch,
    filter: bright,
    effect: { kind: 'flash', intensity: 0.7 },
  },
  { beats: 1, move: whip(1), filter: bright },
  { beats: 2, move: tilt(-1), filter: bright },
  { beats: 2, move: pull, filter: bright },
  { beats: 1, move: punch, filter: bright },
  { beats: 1, move: whip(-1), filter: bright },
]

export const THANKS_SHOTS: readonly Shot[] = [
  {
    beats: 3,
    move: drift,
    filter: golden,
    effect: { kind: 'vignette', intensity: 0.5 },
  },
  {
    beats: 3,
    move: pull,
    filter: golden,
    effect: { kind: 'vignette', intensity: 0.5 },
  },
]

export const FINALE_SHOTS: readonly Shot[] = [
  {
    beats: 2,
    move: punch,
    filter: bright,
    effect: { kind: 'flash', intensity: 1 },
  },
  { beats: 2, move: whip(1), filter: bright },
  { beats: 1, move: punch, filter: bright },
  { beats: 1, move: whip(-1), filter: bright },
  { beats: 2, move: pull, filter: bright },
  {
    beats: 2,
    move: punch,
    filter: bright,
    effect: { kind: 'flash', intensity: 0.7 },
  },
  { beats: 2, move: tilt(1), filter: bright },
  { beats: 1, move: punch, filter: bright },
  { beats: 1, move: whip(1), filter: bright },
  { beats: 2, move: pull, filter: bright },
  {
    beats: 2,
    move: punch,
    filter: bright,
    effect: { kind: 'flash', intensity: 0.7 },
  },
  { beats: 2, move: whip(-1), filter: bright },
  { beats: 2, move: tilt(-1), filter: bright },
  { beats: 2, move: pull, filter: bright },
]

const closing = {
  beats: 2,
  filter: golden,
  effect: { kind: 'vignette', intensity: 0.75 },
} as const

export const FAREWELL_SHOTS: readonly Shot[] = [
  { ...closing, move: drift },
  { ...closing, move: pull },
  { ...closing, move: drift },
  { ...closing, move: pull },
]
