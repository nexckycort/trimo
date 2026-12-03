import { describe, expect, test } from 'bun:test'
import { addAudioClip, trimAudioClip } from './audio.ts'
import { audioAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import {
  addMarkers,
  beatTimesOnTimeline,
  clearMarkers,
  removeMarkerNear,
} from './markers.ts'

const empty = () => projectWith(videoAsset('a', 10_000_000))

describe('addMarkers', () => {
  test('adds markers sorted by time', () => {
    const project = addMarkers(empty(), [
      { id: 'b', timeUs: 2_000_000 },
      { id: 'a', timeUs: 1_000_000.4 },
    ])

    expect(project.markers).toEqual([
      { id: 'a', timeUs: 1_000_000 },
      { id: 'b', timeUs: 2_000_000 },
    ])
  })

  test('skips markers on top of an existing one', () => {
    const project = addMarkers(empty(), [{ id: 'a', timeUs: 1_000_000 }])

    expect(addMarkers(project, [{ id: 'b', timeUs: 1_020_000 }])).toBe(project)
    expect(
      addMarkers(empty(), [
        { id: 'a', timeUs: 1_000_000 },
        { id: 'b', timeUs: 1_010_000 },
      ]).markers
    ).toEqual([{ id: 'a', timeUs: 1_000_000 }])
  })

  test('ignores negative times', () => {
    const project = empty()

    expect(addMarkers(project, [{ id: 'a', timeUs: -1 }])).toBe(project)
  })
})

describe('removing markers', () => {
  test('removes the marker near a time', () => {
    const project = addMarkers(empty(), [
      { id: 'a', timeUs: 1_000_000 },
      { id: 'b', timeUs: 2_000_000 },
    ])

    expect(removeMarkerNear(project, 1_030_000).markers).toEqual([
      { id: 'b', timeUs: 2_000_000 },
    ])
    expect(removeMarkerNear(project, 5_000_000)).toBe(project)
  })

  test('clears every marker', () => {
    const project = addMarkers(empty(), [{ id: 'a', timeUs: 1_000_000 }])

    expect(clearMarkers(project).markers).toEqual([])
    expect(clearMarkers(empty()).markers).toEqual([])
  })
})

describe('beatTimesOnTimeline', () => {
  test('maps source beats inside the clip to timeline times', () => {
    const project = trimAudioClip(
      addAudioClip(empty(), audioAsset('song', 10_000_000), 'music', 1_000_000),
      'music',
      'start',
      2_000_000
    )

    const clip = project.audioClips.at(0)
    if (!clip) throw new Error('The project has no audio clip')

    expect(
      beatTimesOnTimeline(clip, [1_000_000, 2_000_000, 2_500_000, 10_000_000])
    ).toEqual([3_000_000, 3_500_000])
  })
})
