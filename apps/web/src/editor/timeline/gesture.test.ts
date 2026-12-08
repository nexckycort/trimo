import { describe, expect, test } from 'bun:test'
import { trimAudioClip, trimClip } from '@trimo/core'
import { sceneOf, threeClips } from './fixtures.test-support'
import {
  beginGesture,
  drawnEndUs,
  drawnStartUs,
  drawnTop,
  draggedEndUs,
  endGesture,
  updateGesture,
} from './gesture'
import type { Hit, Zone } from './hit-test'
import { LANES } from './metrics'

const scene = sceneOf()
const snapUs = 80_000

const clipHit = (index: number, zone: Zone): Hit => ({
  kind: 'item',
  lane: 'clip',
  id: scene.clips[index]?.id ?? '',
  index,
  zone,
})

describe('trimming', () => {
  test('releasing commits one trim with the dragged distance', () => {
    const begun = beginGesture(clipHit(1, 'end'), scene, 0, {
      us: 6_000_000,
      x: 600,
      y: 0,
    })
    const dragged = updateGesture(
      begun,
      scene,
      { us: 5_300_000, x: 530, y: 0 },
      snapUs
    )
    expect(endGesture(dragged)).toEqual({
      type: 'trim',
      lane: 'clip',
      id: 'b',
      edge: 'end',
      deltaUs: -700_000,
    })
  })

  test('the edge snaps to the playhead and shows a guide there', () => {
    const begun = beginGesture(clipHit(1, 'end'), scene, 4_500_000, {
      us: 6_000_000,
      x: 600,
      y: 0,
    })
    const dragged = updateGesture(
      begun,
      scene,
      { us: 4_540_000, x: 454, y: 0 },
      snapUs
    )
    expect(dragged).toMatchObject({ deltaUs: -1_500_000, guideUs: 4_500_000 })
  })

  test('a trim stops where the media runs out', () => {
    const begun = beginGesture(clipHit(1, 'end'), scene, 0, {
      us: 6_000_000,
      x: 600,
      y: 0,
    })
    const dragged = updateGesture(
      begun,
      scene,
      { us: 9_000_000, x: 900, y: 0 },
      snapUs
    )
    expect(dragged).toMatchObject({ deltaUs: 0, guideUs: null })
  })

  test('a click on an edge that barely moves trims nothing', () => {
    const begun = beginGesture(clipHit(1, 'start'), scene, 2_010_000, {
      us: 2_000_000,
      x: 200,
      y: 0,
    })
    const nudged = updateGesture(
      begun,
      scene,
      { us: 2_010_000, x: 201, y: 0 },
      snapUs
    )
    expect(endGesture(nudged)).toBeNull()
  })

  test('a clip edge does not snap to the clips it drags along', () => {
    const shorter = sceneOf(trimClip(threeClips(), 'b', 'end', -2_000_000))
    const begun = beginGesture(clipHit(1, 'end'), shorter, 0, {
      us: 4_000_000,
      x: 400,
      y: 0,
    })
    const dragged = updateGesture(
      begun,
      shorter,
      { us: 4_040_000, x: 404, y: 0 },
      snapUs
    )
    expect(dragged).toMatchObject({ deltaUs: 40_000, guideUs: null })
  })

  test("trimming a clip's end moves every later clip with it", () => {
    const begun = beginGesture(clipHit(1, 'end'), scene, 0, {
      us: 6_000_000,
      x: 600,
      y: 0,
    })
    const dragged = updateGesture(
      begun,
      scene,
      { us: 5_500_000, x: 550, y: 0 },
      snapUs
    )
    expect(drawnEndUs(dragged, 'clip', 1, 6_000_000, scene.clips)).toBe(
      5_500_000
    )
    expect(drawnStartUs(dragged, 'clip', 2, 6_000_000, scene.clips)).toBe(
      5_500_000
    )
    expect(drawnEndUs(dragged, 'clip', 0, 2_000_000, scene.clips)).toBe(
      2_000_000
    )
  })

  test("trimming a clip's start pins later clips and moves earlier ones", () => {
    const begun = beginGesture(clipHit(1, 'start'), scene, 0, {
      us: 2_000_000,
      x: 200,
      y: 0,
    })
    const dragged = updateGesture(
      begun,
      scene,
      { us: 2_500_000, x: 250, y: 0 },
      snapUs
    )
    expect(drawnStartUs(dragged, 'clip', 1, 2_000_000, scene.clips)).toBe(
      2_500_000
    )
    expect(drawnEndUs(dragged, 'clip', 1, 6_000_000, scene.clips)).toBe(
      6_000_000
    )
    expect(drawnStartUs(dragged, 'clip', 2, 6_000_000, scene.clips)).toBe(
      6_000_000
    )
    expect(drawnEndUs(dragged, 'clip', 0, 2_000_000, scene.clips)).toBe(
      2_500_000
    )
  })
})

describe('reordering', () => {
  test('a click without moving changes nothing', () => {
    const begun = beginGesture(clipHit(0, 'body'), scene, 0, {
      us: 1_000_000,
      x: 100,
      y: 0,
    })
    const nudged = updateGesture(
      begun,
      scene,
      { us: 1_010_000, x: 101, y: 0 },
      snapUs
    )
    expect(endGesture(nudged)).toBeNull()
  })

  test('dragging the first clip past the second swaps them', () => {
    const begun = beginGesture(clipHit(0, 'body'), scene, 0, {
      us: 1_000_000,
      x: 100,
      y: 0,
    })
    const dragged = updateGesture(
      begun,
      scene,
      { us: 5_500_000, x: 550, y: 0 },
      snapUs
    )
    expect(drawnStartUs(dragged, 'clip', 1, 2_000_000, scene.clips)).toBe(0)
    expect(endGesture(dragged)).toEqual({
      type: 'reorder',
      id: 'a',
      toIndex: 1,
    })
  })
})

describe('moving a lane item', () => {
  const textStartUs =
    scene.items.find((item) => item.lane === 'text')?.startUs ?? 0
  const hit: Hit = {
    kind: 'item',
    lane: 'text',
    id: 'title',
    index: 0,
    zone: 'body',
  }

  test('snaps its start to a clip edge', () => {
    const begun = beginGesture(hit, scene, 0, { us: textStartUs, x: 300, y: 0 })
    const dragged = updateGesture(
      begun,
      scene,
      { us: textStartUs - 960_000, x: 204, y: 0 },
      snapUs
    )
    expect(dragged).toMatchObject({ deltaUs: -1_000_000, guideUs: 2_000_000 })
    expect(endGesture(dragged)).toEqual({
      type: 'move',
      lane: 'text',
      id: 'title',
      startUs: 2_000_000,
      track: 0,
    })
  })

  test('cannot be dragged before the start of the project', () => {
    const begun = beginGesture(hit, scene, 0, { us: textStartUs, x: 300, y: 0 })
    const dragged = updateGesture(
      begun,
      scene,
      { us: -9_000_000, x: 0, y: 0 },
      snapUs
    )
    expect(endGesture(dragged)).toMatchObject({ startUs: 0 })
  })
})

describe('dragging audio between tracks', () => {
  const hit: Hit = {
    kind: 'item',
    lane: 'audio',
    id: 'music',
    index: 0,
    zone: 'body',
  }
  const rowStep = LANES.audioHeight + LANES.rowGap
  const rowMiddle = (track: number) =>
    scene.audioTop + track * rowStep + LANES.audioHeight / 2

  test('dropping a row lower moves the clip to a new track in place', () => {
    const begun = beginGesture(hit, scene, 0, {
      us: 2_000_000,
      x: 200,
      y: rowMiddle(0),
    })
    const dragged = updateGesture(
      begun,
      scene,
      { us: 2_000_000, x: 200, y: rowMiddle(1) },
      snapUs
    )
    expect(drawnTop(dragged, 'audio', 0, 50)).toBe(50 + rowStep)
    expect(endGesture(dragged)).toEqual({
      type: 'move',
      lane: 'audio',
      id: 'music',
      startUs: 1_000_000,
      track: 1,
    })
  })

  test('a drag that stays on its row and time changes nothing', () => {
    const begun = beginGesture(hit, scene, 0, {
      us: 2_000_000,
      x: 200,
      y: rowMiddle(0),
    })
    const nudged = updateGesture(
      begun,
      scene,
      { us: 2_000_000, x: 200, y: rowMiddle(0) + 5 },
      snapUs
    )
    expect(endGesture(nudged)).toBeNull()
  })
})

const musicHit = (zone: Zone): Hit => ({
  kind: 'item',
  lane: 'audio',
  id: 'music',
  index: 0,
  zone,
})

describe('audio past the end of the video', () => {
  test('the clip snaps to the video end, then follows the pointer past it', () => {
    const begun = beginGesture(musicHit('body'), scene, 0, {
      us: 2_000_000,
      x: 200,
      y: scene.audioTop + LANES.audioHeight / 2,
    })
    const braked = updateGesture(
      begun,
      scene,
      { us: 3_040_000, x: 304, y: scene.audioTop + LANES.audioHeight / 2 },
      snapUs
    )
    const past = updateGesture(
      braked,
      scene,
      { us: 6_000_000, x: 600, y: scene.audioTop + LANES.audioHeight / 2 },
      snapUs
    )
    expect(draggedEndUs(braked)).toBe(8_000_000)
    expect(draggedEndUs(past)).toBe(11_000_000)
    expect(endGesture(past)).toEqual({
      type: 'move',
      lane: 'audio',
      id: 'music',
      startUs: 5_000_000,
      track: 0,
    })
  })

  test('the end handle stops only where the track runs out', () => {
    const shortened = sceneOf(
      trimAudioClip(threeClips(), 'music', 'end', -3_000_000)
    )
    const begun = beginGesture(musicHit('end'), shortened, 0, {
      us: 4_000_000,
      x: 400,
      y: scene.audioTop + LANES.audioHeight / 2,
    })
    const dragged = updateGesture(
      begun,
      shortened,
      { us: 20_000_000, x: 2000, y: scene.audioTop + LANES.audioHeight / 2 },
      snapUs
    )
    expect(draggedEndUs(dragged)).toBe(7_000_000)
    expect(endGesture(dragged)).toMatchObject({ deltaUs: 3_000_000 })
  })
})
