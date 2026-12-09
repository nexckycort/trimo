import { expect, test } from 'bun:test'
import { addImported, createProject, type Asset } from '@trimo/core'
import { applyEdits } from './apply-edits.ts'
import { compileTimeline } from './compile-timeline.ts'
import { summarizeProject } from './summary.ts'

const asset: Asset = {
  id: 'a',
  uri: 'media/a.mp4',
  kind: 'video',
  durationUs: 8_000_000,
  width: 1920,
  height: 1080,
}
const project = addImported(
  createProject({ id: 'p', name: 'P', now: 0 }),
  [asset],
  () => 'clip'
)

test('compiling a summarized timeline leaves the project unchanged', () => {
  const summary = summarizeProject(project)
  const ops = compileTimeline(project, {
    clips: summary.clips.map((clip) => ({
      id: clip.id,
      inUs: clip.inUs,
      outUs: clip.outUs,
      speed: clip.speed,
      volume: clip.volume,
    })),
  })
  const outcome = applyEdits(project, ops, {
    media: () => asset,
    newId: () => 'generated',
  })
  expect(outcome._tag).toBe('Applied')
  if (outcome._tag === 'Applied') expect(outcome.project).toEqual(project)
})

test('compiling a reordered timeline emits matching move operations', () => {
  const withTwo = addImported(
    project,
    [{ ...asset, id: 'b', uri: 'media/b.mp4' }],
    () => 'second'
  )
  expect(
    compileTimeline(withTwo, {
      clips: [{ id: 'second' }, { id: 'clip' }],
    }).filter((op) => op.op === 'move_clip')
  ).toEqual([
    { op: 'move_clip', clipId: 'second', toIndex: 0 },
    { op: 'move_clip', clipId: 'clip', toIndex: 1 },
  ])
})
