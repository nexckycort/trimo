import { expect, test } from 'bun:test'
import type { TransitionKind } from '@trimo/core'
import { TRANSITION_FLOATS, writeTransition } from './transition.ts'

const params = (kind: TransitionKind, progress: number) => {
  const out = new Float32Array(TRANSITION_FLOATS)
  writeTransition(out, kind, progress, 0.5)
  const layer = (offset: number) => ({
    offset: [out[offset], out[offset + 1]],
    zoom: out[offset + 2],
    weight: out[offset + 3],
    blur: [out[offset + 4], out[offset + 5]],
    turn: [out[offset + 6], out[offset + 7]],
  })
  return {
    outgoing: layer(0),
    incoming: layer(8),
    wipe: [...out.subarray(16, 19)],
    base: out[21],
    glitch: [out[22], out[23]],
  }
}

test('fade goes through black at the middle', () => {
  expect(params('fade', 0.25).outgoing.weight).toBeCloseTo(0.5, 6)
  expect(params('fade', 0.25).incoming.weight).toBe(0)
  expect(params('fade', 0.5).outgoing.weight).toBe(0)
  expect(params('fade', 0.5).incoming.weight).toBe(0)
  expect(params('fade', 0.75).incoming.weight).toBeCloseTo(0.5, 6)
})

test('dissolve crossfades the incoming clip over the outgoing one', () => {
  const dissolve = params('dissolve', 0.3)
  expect(dissolve.outgoing.weight).toBe(1)
  expect(dissolve.incoming.weight).toBeCloseTo(0.3, 6)
})

test('slides push the outgoing clip out as the incoming one comes in', () => {
  expect(params('slideLeft', 0.25).outgoing.offset).toEqual([-0.25, 0])
  expect(params('slideLeft', 0.25).incoming.offset).toEqual([0.75, 0])
  expect(params('slideRight', 0.25).outgoing.offset).toEqual([0.25, 0])
  expect(params('slideRight', 0.25).incoming.offset).toEqual([-0.75, 0])
  expect(params('slideUp', 0.25).outgoing.offset).toEqual([0, -0.25])
  expect(params('slideUp', 0.25).incoming.offset).toEqual([0, 0.75])
  expect(params('slideUp', 0.25).incoming.weight).toBe(1)
})

test('zoom in magnifies the outgoing clip and zoom out settles the incoming one from 2x', () => {
  expect(params('zoomIn', 0.5).outgoing.zoom).toBe(1.5)
  expect(params('zoomIn', 0.5).incoming.zoom).toBe(1)
  expect(params('zoomOut', 0).incoming.zoom).toBe(2)
  expect(params('zoomOut', 1).incoming.zoom).toBe(1)
  expect(params('zoomOut', 0.5).incoming.weight).toBe(0.5)
})

test('wipe sweeps a soft edge from just off the left to just off the right', () => {
  expect(params('wipe', 0).wipe[0]).toBeCloseTo(-0.02, 6)
  expect(params('wipe', 1).wipe[0]).toBeCloseTo(1.02, 6)
  expect(
    params('wipe', 0.5)
      .wipe.slice(1)
      .map((value) => +value.toFixed(4))
  ).toEqual([1, 0.02])
  expect(params('wipe', 0.5).incoming.weight).toBe(1)
})

test('blur grows on the outgoing clip and fades from the incoming one, round on screen', () => {
  const blur = params('blur', 0.25)
  expect(blur.outgoing.blur[0]).toBeCloseTo(0.01, 6)
  expect(blur.outgoing.blur[1]).toBeCloseTo(0.005, 6)
  expect(blur.incoming.blur[0]).toBeCloseTo(0.03, 6)
  expect(blur.incoming.weight).toBeCloseTo(0.25, 6)
})

test('slide down pushes the outgoing clip down as the incoming one drops in', () => {
  expect(params('slideDown', 0.25).outgoing.offset).toEqual([0, 0.25])
  expect(params('slideDown', 0.25).incoming.offset).toEqual([0, -0.75])
  expect(params('slideDown', 0.25).incoming.weight).toBe(1)
})

test('flash goes through white at the middle', () => {
  const flash = params('flash', 0.5)
  expect(flash.base).toBe(1)
  expect(flash.outgoing.weight).toBe(0)
  expect(flash.incoming.weight).toBe(0)
  expect(params('flash', 0.75).incoming.weight).toBeCloseTo(0.5, 6)
  expect(params('fade', 0.5).base).toBe(0)
})

test('spin turns both clips half a turn clockwise while they shrink and crossfade', () => {
  const spin = params('spin', 0.5)
  expect(spin.outgoing.zoom).toBeCloseTo(0.5, 6)
  expect(spin.incoming.zoom).toBeCloseTo(0.5, 6)
  expect(spin.outgoing.turn[1]).toBeCloseTo(1, 6)
  expect(spin.incoming.turn[1]).toBeCloseTo(-1, 6)
  expect(spin.incoming.weight).toBe(0.5)
  expect(params('spin', 1).incoming.turn[0]).toBeCloseTo(1, 6)
  expect(params('dissolve', 0.5).outgoing.turn).toEqual([1, 0])
})

test('zoom blur zooms and blurs the outgoing clip into the incoming one', () => {
  const zoomBlur = params('zoomBlur', 0.25)
  expect(zoomBlur.outgoing.zoom).toBe(1.25)
  expect(zoomBlur.incoming.zoom).toBe(1.75)
  expect(zoomBlur.outgoing.blur[0]).toBeCloseTo(0.01, 6)
  expect(zoomBlur.incoming.blur[0]).toBeCloseTo(0.03, 6)
  expect(zoomBlur.incoming.weight).toBe(0.25)
})

test('glitch peaks at the cut to the incoming clip', () => {
  expect(params('glitch', 0.25).incoming.weight).toBe(0)
  expect(params('glitch', 0.5).incoming.weight).toBe(1)
  expect(params('glitch', 0.5).glitch).toEqual([1, 5])
  expect(params('glitch', 0.25).glitch).toEqual([0.5, 2])
  expect(params('glitch', 1).glitch).toEqual([0, 9])
  expect(params('dissolve', 0.5).glitch).toEqual([0, 0])
})

test('progress is clamped to the transition window', () => {
  expect(params('slideLeft', 1.5).outgoing.offset).toEqual([-1, 0])
  expect(params('dissolve', -1).incoming.weight).toBe(0)
})
