import { expect, test } from 'bun:test'
import { Schema } from 'effect'
import { createSession } from '../bridge/session.js'
import { createIterationTools } from './iteration-tools.js'

const tools = () =>
  createIterationTools(createSession(async () => 'pairing', 10))

test('exposes the iteration tools in protocol order with honest hints', () => {
  const definitions = tools()
  expect(definitions.map((tool) => tool.name)).toEqual([
    'inspect_motion',
    'contact_sheet',
    'inspect_colors',
    'detect_black_frames',
    'inspect_keyframes',
    'inspect_layout',
    'validate_project',
    'inspect_audio',
    'detect_beats',
    'compare_revisions',
    'get_feedback',
    'add_feedback',
    'resolve_feedback',
    'preview_range',
    'render_range',
  ])
  const byName = new Map(definitions.map((tool) => [tool.name, tool]))
  expect(byName.get('inspect_motion')?.annotations?.readOnlyHint).toBe(true)
  expect(byName.get('add_feedback')?.annotations?.readOnlyHint).toBe(false)
  expect(byName.get('preview_range')?.annotations?.openWorldHint).toBe(true)
})

test('range export input accepts only the documented resolutions', () => {
  const preview = tools().find((tool) => tool.name === 'preview_range')
  if (!preview) throw new Error('Missing preview_range')
  const decode = Schema.decodeUnknownSync(preview.input)
  expect(
    decode({ outputPath: 'clip.mp4', startUs: 4_000_000, endUs: 6_000_000 })
  ).toMatchObject({ outputPath: 'clip.mp4', startUs: 4_000_000 })
  expect(() =>
    decode({
      outputPath: 'clip.mp4',
      startUs: 4_000_000,
      endUs: 6_000_000,
      resolution: 999,
    })
  ).toThrow()
})

test('render range accepts the export format options', () => {
  const render = tools().find((tool) => tool.name === 'render_range')
  if (!render) throw new Error('Missing render_range')
  const decode = Schema.decodeUnknownSync(render.input)
  const range = { outputPath: 'clip.gif', startUs: 0, endUs: 2_000_000 }
  expect(
    decode({ ...range, format: 'gif', gifWidth: 320, gifFps: 10 })
  ).toMatchObject({ format: 'gif', gifWidth: 320 })
  expect(
    decode({ ...range, loudness: 'podcast', maxSizeMb: 8, subtitles: 'srt' })
  ).toMatchObject({ loudness: 'podcast', maxSizeMb: 8 })
  expect(() => decode({ ...range, loudness: 'loud' })).toThrow()
})
