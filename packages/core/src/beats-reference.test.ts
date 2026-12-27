import { describe, expect, test } from 'bun:test'
import { planCutSnaps, snapCutsToBeats } from './cut-snap.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { addMarkers, MARKER_MERGE_US } from './markers.ts'
import type { Clip, Marker, Project } from './project.ts'
import { pickOne, seeded } from './text-block.test-support.ts'
import { layoutClips } from './timeline.ts'

const randomMarkers = (
  random: () => number,
  name: string,
  length: number
): Marker[] =>
  Array.from({ length }, (_, at) => ({
    id: `${name}${at}`,
    timeUs: Math.floor(random() * 400) * 25_000,
  }))

const addOneByOne = (project: Project, markers: readonly Marker[]) =>
  markers.reduce<Marker[]>((all, marker) => {
    if (
      all.some(
        (other) => Math.abs(other.timeUs - marker.timeUs) < MARKER_MERGE_US
      )
    )
      return all
    const later = all.findIndex((other) => other.timeUs > marker.timeUs)
    return all.toSpliced(later < 0 ? all.length : later, 0, marker)
  }, project.markers.slice())

const randomCuts = (random: () => number): Project => {
  const project = projectWith(
    ...Array.from({ length: 2 + Math.floor(random() * 6) }, (_, at) =>
      videoAsset(`v${at}`, 4_000_000)
    )
  )
  return {
    ...project,
    clips: project.clips.map((clip): Clip => {
      const inUs = Math.floor(random() * 40) * 25_000
      return {
        ...clip,
        inUs,
        outUs: inUs + 100_000 + Math.floor(random() * 60) * 25_000,
        speed: pickOne([1, 1, 0.7, 2], random),
        ...(random() < 0.2 && {
          transition: { kind: 'fade', durationUs: 300_000 },
        }),
      }
    }),
    markers: randomMarkers(random, 'm', 60),
  }
}

describe('adding many markers', () => {
  test('gives what adding them one after another gives', () => {
    const random = seeded(3)
    Array.from({ length: 200 }, () => {
      const project = {
        ...projectWith(videoAsset('a', 10_000_000)),
        markers: randomMarkers(random, 'old', Math.floor(random() * 30)),
      }
      const added = randomMarkers(random, 'new', Math.floor(random() * 60))

      expect(addMarkers(project, added).markers).toEqual(
        addOneByOne(project, added)
      )
    })
  })
})

describe('snapping many cuts', () => {
  test('moves each cut to the nearest beat no other cut took', () => {
    const random = seeded(5)
    const plans = Array.from({ length: 200 }, () => {
      const project = randomCuts(random)
      const snaps = planCutSnaps(project, 200_000)
      const placed = layoutClips(snapCutsToBeats(project, 200_000).clips)

      snaps.forEach((snap, at) => {
        const taken = new Set(snaps.slice(0, at).map((other) => other.toUs))
        const nearest = project.markers
          .map((marker) => marker.timeUs)
          .filter((timeUs) => !taken.has(timeUs))
          .toSorted(
            (a, b) => Math.abs(a - snap.fromUs) - Math.abs(b - snap.fromUs)
          )
        expect(nearest[0]).toBe(snap.toUs)
        const cutUs = placed.find((clip) => clip.id === snap.clipId)!.startUs
        expect(Math.abs(cutUs - snap.toUs)).toBeLessThanOrEqual(4)
      })
      return snaps.length
    })

    expect(Math.max(...plans)).toBeGreaterThan(2)
  })

  test('takes the beat listed first when two are as near', () => {
    const project = projectWith(
      videoAsset('a', 10_000_000),
      videoAsset('b', 10_000_000)
    )
    const plan = (...times: number[]) =>
      planCutSnaps(
        {
          ...project,
          clips: project.clips.map((clip) => ({
            ...clip,
            inUs: 1_000_000,
            outUs: 5_000_000,
          })),
          markers: times.map((timeUs, at) => ({ id: `m${at}`, timeUs })),
        },
        200_000
      ).map((snap) => snap.toUs)

    expect(plan(3_900_000, 4_100_000)).toEqual([3_900_000])
    expect(plan(4_100_000, 3_900_000)).toEqual([4_100_000])
  })
})
