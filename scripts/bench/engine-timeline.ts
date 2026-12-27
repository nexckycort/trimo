import { deepStrictEqual } from 'node:assert'
import { toEngineTimeline } from '../../packages/core/src/engine.ts'
import {
  audioAsset,
  projectWith,
  videoAsset,
} from '../../packages/core/src/fixtures.test-support.ts'
import type { Project } from '../../packages/core/src/project.ts'

const SLICE_US = 2_000_000
const KEPT_US = 1_700_000
const SPEECH = { startUs: 100_000, endUs: 1_600_000 }
const DUCK = { amountDb: 12, attackUs: 200_000, releaseUs: 600_000 }

const roughCut = (clips: number, songs: number, ducked: boolean): Project => {
  const base = projectWith(videoAsset('talk', clips * SLICE_US))
  const songUs = Math.ceil((clips * KEPT_US) / songs)
  return {
    ...base,
    clips: Array.from({ length: clips }, (_, index) => ({
      ...base.clips[0],
      id: `clip-${index}`,
      inUs: index * SLICE_US,
      outUs: index * SLICE_US + KEPT_US,
    })),
    assets: { ...base.assets, song: audioAsset('song', songUs) },
    voiceActivity: {
      talk: {
        fromUs: 0,
        toUs: clips * SLICE_US,
        ranges: Array.from({ length: clips }, (_, index) => ({
          startUs: index * SLICE_US + SPEECH.startUs,
          endUs: index * SLICE_US + SPEECH.endUs,
        })),
      },
    },
    audioClips: Array.from({ length: songs }, (_, index) => ({
      id: `song-${index}`,
      assetId: 'song',
      startUs: index * songUs,
      inUs: 0,
      outUs: songUs,
      volume: 1,
      fadeInUs: 0,
      fadeOutUs: 0,
      track: 0,
      ...(ducked ? { duck: DUCK } : {}),
    })),
  }
}

const expectedRanges = (project: Project, songIndex: number) => {
  const song = project.audioClips[songIndex]
  const fromUs = song.startUs - DUCK.releaseUs
  const toUs = song.startUs + song.outUs + DUCK.attackUs
  return project.clips
    .map((_, index) => ({
      startUs: index * KEPT_US + SPEECH.startUs,
      endUs: index * KEPT_US + SPEECH.endUs,
    }))
    .filter((range) => range.endUs > fromUs && range.startUs < toUs)
}

const measure = (project: Project) => {
  const samples = Array.from({ length: 36 }, () => {
    const edited = { ...project }
    const start = performance.now()
    const timeline = toEngineTimeline(edited)
    const elapsed = performance.now() - start
    if (timeline.segments.length !== project.clips.length)
      throw new Error('Unexpected segment count')
    return elapsed
  })
    .slice(6)
    .sort((a, b) => a - b)
  return {
    medianMs: (samples[14] + samples[15]) / 2,
    p95Ms: samples[28],
  }
}

for (const [clips, songs] of [
  [10, 1],
  [30, 1],
  [100, 4],
  [300, 4],
  [600, 4],
  [1000, 4],
  [1000, 1000],
] as const) {
  const project = roughCut(clips, songs, true)
  const timeline = toEngineTimeline(project)
  deepStrictEqual(timeline.audio.length, songs)
  timeline.audio.forEach((audio, index) =>
    deepStrictEqual(audio.duck?.ranges, expectedRanges(project, index))
  )
  const ducked = measure(project)
  console.log({
    clips,
    songs,
    duckedMedianMs: ducked.medianMs,
    duckedP95Ms: ducked.p95Ms,
    plainMedianMs: measure(roughCut(clips, songs, false)).medianMs,
  })
}
