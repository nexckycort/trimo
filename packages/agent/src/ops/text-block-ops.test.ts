import { expect, test } from 'bun:test'
import {
  addImported,
  addKeyframe,
  addText,
  applyTextBlock,
  createProject,
  decodeProject,
  designLayers,
  encodeProject,
  type Project,
  setCanvasRatio,
  TEXT_DESIGNS,
} from '@trimo/core'
import { applyEdits } from '../apply-edits.ts'
import type { EditOp } from './index.ts'

const base = addImported(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [
    {
      id: 'a',
      uri: 'a',
      kind: 'video',
      durationUs: 8_000_000,
      width: 1920,
      height: 1080,
    },
  ],
  () => 'clip'
)

const withDesign = (
  design: (typeof TEXT_DESIGNS)[number],
  ratio: '16:9' | '9:16',
  keyed: boolean
) => {
  const project = applyTextBlock(
    addText(setCanvasRatio(base, ratio), 't', 0, 'Hello'),
    't',
    designLayers(design, ['One', 'Two', 'Three']),
    { timeUs: 0 }
  )
  if (!keyed) return project
  return [0, 2_000_000].reduce(
    (next, timeUs) => addKeyframe(next, { kind: 'text', id: 't' }, timeUs),
    project
  )
}

const edited = (project: Project, ops: readonly EditOp[]) => {
  const outcome = applyEdits(project, ops, {
    media: () => undefined,
    newId: () => 'new',
  })
  if (outcome._tag === 'Rejected') throw new Error(outcome.message)
  return outcome.project
}

const PLACES = [-1, 0, 0.05, 0.5, 0.95, 2]
const TURNS = [-135, 45, 90, 180]

const opsFor = (textId: string, seed: number): readonly EditOp[] => {
  const pick = (values: readonly number[], salt: number) =>
    values[(seed * salt + (seed >> 2)) % values.length] ?? 0
  const atUs = pick([0, 1_000_000, 2_000_000, 2_999_999], 1)
  return [
    {
      op: 'update_text',
      textId,
      atUs,
      x: pick(PLACES, 5),
      y: pick(PLACES, 7),
      rotation: pick(TURNS, 3),
    },
    {
      op: 'set_keyframe',
      target: { kind: 'text', id: textId },
      atUs: pick([0, 500_000, 2_500_000], 5),
      placement: { y: pick(PLACES, 11), size: pick([0, 0.02, 0.1, 5], 3) },
    },
    { op: 'update_text', textId, style: { size: pick([0, 0.05, 9], 5) } },
    { op: 'duplicate_text', textId, newTextId: `copy-${seed}` },
    { op: 'update_text', textId, atUs, rotation: pick(TURNS, 5) },
  ]
}

test.each([
  ['16:9', false],
  ['16:9', true],
  ['9:16', false],
  ['9:16', true],
] as const)(
  'agent edits of every design can be saved in %s, keyframes: %s',
  (ratio, keyed) => {
    const broken = TEXT_DESIGNS.flatMap((design) => {
      const project = withDesign(design, ratio, keyed)
      return project.texts.flatMap((text, index) =>
        Array.from({ length: 24 }, (_, seed) => seed + index).flatMap((seed) =>
          decodeProject(encodeProject(edited(project, opsFor(text.id, seed))))
            ._tag === 'Ok'
            ? []
            : [`${design.id} ${text.id} ${seed}`]
        )
      )
    })

    expect(broken).toEqual([])
  }
)

test('a postcard at the bottom can be turned upside down', () => {
  const design = TEXT_DESIGNS.find(({ id }) => id === 'postcard')
  if (!design) throw new Error('There is no postcard design')
  const turned = edited(withDesign(design, '16:9', false), [
    { op: 'update_text', textId: 't', y: 0.95, rotation: 180 },
  ])

  expect(decodeProject(encodeProject(turned))._tag).toBe('Ok')
})
