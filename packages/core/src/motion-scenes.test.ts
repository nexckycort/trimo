import { expect, test } from 'bun:test'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { addMotionTitles } from './motion-edit.ts'
import { buildMotionScene, evaluateMotionGraphic } from './motion-scenes.ts'

const input = {
  title: 'Journey',
  subtitle: 'Colombia',
  startUs: 0,
  durationUs: 3_000_000,
}

test('text presets produce editable layers and do not mutate the original project', () => {
  const project = projectWith(videoAsset('v', 5_000_000))
  let i = 0
  const next = addMotionTitles(
    project,
    { ...input, preset: 'lowerThird' },
    () => `text-${++i}`
  )
  expect(project.texts).toHaveLength(0)
  expect(next.texts).toHaveLength(2)
  expect(next.texts[0]).toMatchObject({
    text: 'Journey',
    startUs: 0,
    endUs: 3_000_000,
    x: 0.5,
    y: 0.73,
  })
})
test('route marker evaluation is deterministic and works backwards', () => {
  const scene = buildMotionScene({
    ...input,
    preset: 'route',
    aspect: 16 / 9,
    points: [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ],
  })
  const marker = scene.graphics[1]
  if (!marker) throw new Error('missing marker graphic')
  const firstFrame = marker.frames[0]
  const lastFrame = marker.frames.at(-1)
  if (!firstFrame || !lastFrame) throw new Error('missing marker frames')
  expect(evaluateMotionGraphic(marker, 1_500_000).x).toBeCloseTo(0.5)
  expect(evaluateMotionGraphic(marker, 0)).toEqual(firstFrame)
  expect(evaluateMotionGraphic(marker, 99_000_000)).toEqual(lastFrame)
})
test('invalid data is rejected before shape generation', () => {
  expect(() =>
    buildMotionScene({ ...input, preset: 'waveform', samples: [0, 2] })
  ).toThrow()
  expect(() =>
    buildMotionScene({ ...input, preset: 'title', accent: '<script>' })
  ).toThrow()
})
