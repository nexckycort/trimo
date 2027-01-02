import { expect, test } from 'bun:test'
import {
  addAudioClip,
  addFilterSegment,
  addText,
  addVideoAudio,
  type Asset,
  createProject,
  decodeProject,
  decodeProjectSummary,
  encodeProject,
  insertClips,
  type Project,
  projectProblem,
  setAudioClipSpeed,
  trimFilterSegment,
  trimText,
} from './index.ts'

const asset = (id: string, kind: Asset['kind'], durationUs: number): Asset => ({
  id,
  uri: `${id}.mov`,
  kind,
  durationUs,
  width: 1080,
  height: 1920,
})

const base = insertClips(
  createProject({ id: 'p', name: 'Secret', now: 1 }),
  [{ clipId: 'main', asset: asset('video', 'video', 10_000_000) }],
  0
)

test('a file saved with fractional times opens with whole ones', () => {
  const saved = encodeProject(
    addVideoAudio(
      base,
      asset('song', 'video', 10_033_333.333333334),
      'sound',
      1_000
    )
  )
  const decoded = decodeProject(saved)
  if (decoded._tag !== 'Ok') throw new Error(decoded._tag)
  expect(decoded.project.assets.song?.durationUs).toBe(10_033_333)
  expect(decoded.project.audioClips[0]?.outUs).toBe(10_033_333)
  expect(decodeProjectSummary(saved)._tag).toBe('Ok')
  expect(projectProblem(saved)).toBeNull()
})

test('a file saved with a text before zero opens with it at the start', () => {
  const withText = addText(base, 'title', 0, 'Hi')
  const decoded = decodeProject(
    encodeProject({
      ...withText,
      texts: withText.texts.map((text) => ({ ...text, startUs: -81_864 })),
    })
  )
  if (decoded._tag !== 'Ok') throw new Error(decoded._tag)
  expect(decoded.project.texts[0]?.startUs).toBe(0)
})

test('a problem names the field without ids or content', () => {
  const broken = {
    ...base,
    assets: { video: { ...asset('video', 'video', 10_000_000), width: 1.5 } },
  }
  expect(projectProblem(encodeProject(broken))).toBe(
    'assets.*.width: Expected an integer'
  )
  const clips = base.clips.map((clip) => ({ ...clip, volume: 3 }))
  const problem = projectProblem(encodeProject({ ...base, clips }))
  expect(problem).toStartWith('clips.*.volume: ')
  expect(problem).not.toContain('Secret')
  expect(projectProblem('{')).toBe('unreadable JSON or version')
})

const valid = (project: Project) =>
  expect(projectProblem(encodeProject(project))).toBeNull()

test('trimming the start of a short text never moves it before zero', () => {
  const withText = addText(base, 'title', 0, 'Hi')
  const short = {
    ...withText,
    texts: withText.texts.map((text) => ({
      ...text,
      startUs: 2_470,
      endUs: 418_136,
    })),
  }
  const trimmed = trimText(short, 'title', 'start', 300_000)
  expect(trimmed.texts[0]?.startUs).toBe(2_470)
  valid(trimmed)
  expect(trimText(short, 'title', 'start', -9_000).texts[0]?.startUs).toBe(0)
})

test('trimming the start of a short filter never moves it before zero', () => {
  const filtered = addFilterSegment(base, 'look', 0, 'vivid')
  const short = {
    ...filtered,
    filters: filtered.filters!.map((filter) => ({ ...filter, endUs: 246_147 })),
  }
  const trimmed = trimFilterSegment(short, 'look', 'start', 100_000)
  expect(trimmed.filters?.[0]?.startUs).toBe(0)
  valid(trimmed)
})

test('slowing down a sound that overlaps an earlier one keeps its speed', () => {
  const songs = ['a', 'b', 'c', 'd'].reduce(
    (project, id) =>
      addAudioClip(project, asset(id, 'audio', 8_000_000), `clip-${id}`, 0),
    base
  )
  const overlapping = {
    ...songs,
    audioClips: songs.audioClips.map((clip) =>
      clip.id === 'clip-d' ? { ...clip, startUs: 2_000_000, track: 0 } : clip
    ),
  }
  const slowed = setAudioClipSpeed(overlapping, 'clip-d', 0.5)
  expect(slowed.audioClips.every((clip) => clip.speed !== 0)).toBe(true)
  valid(slowed)
})
