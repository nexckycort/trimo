import { expect, test } from 'bun:test'
import {
  projectWith,
  textOverlay,
  videoAsset,
} from '../fixtures.test-support.ts'
import { addKeyframe } from '../keyframes.ts'
import { decodeProject, encodeProject } from '../project-file.ts'
import type { Project } from '../project.ts'
import { applyTextBlock } from '../text-block-template.ts'
import {
  blockShape,
  blockSteps,
  pickOne,
  seeded,
} from '../text-block.test-support.ts'
import { setTextPlacementAt } from '../text-placement.ts'
import { rotateText } from '../text.ts'
import { designLayers, TEXT_DESIGNS } from './index.ts'

const LANDSCAPE = { width: 1920, height: 1080, fps: 30 }
const PORTRAIT = { width: 1080, height: 1920, fps: 30 }
const SEEDS = [1, 2, 3, 4]

const start = (canvas: Project['canvas']): Project => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  canvas,
  texts: [textOverlay('t', 0, 4_000_000)],
})

const movedUp = (project: Project) =>
  [
    { timeUs: 0, y: 0.93 },
    { timeUs: 2_000_000, y: 0.5 },
  ].reduce(
    (next, { timeUs, y }) =>
      setTextPlacementAt(
        addKeyframe(next, { kind: 'text', id: 't' }, timeUs),
        't',
        timeUs,
        { y }
      ),
    project
  )

const layersOf = (design: (typeof TEXT_DESIGNS)[number]) =>
  designLayers(design, ['First words', 'Second', 'Third'])

const apply = (
  project: Project,
  textId: string,
  design: (typeof TEXT_DESIGNS)[number],
  timeUs: number
) => applyTextBlock(project, textId, layersOf(design), { timeUs })

const expectOpens = (project: Project, change: string) => {
  const decoded = decodeProject(encodeProject(project))
  if (decoded._tag !== 'Ok') throw new Error(`${change} broke the project`)
}

test.each([
  ['landscape', start(LANDSCAPE)],
  ['landscape with keyframes', movedUp(start(LANDSCAPE))],
  ['portrait', start(PORTRAIT)],
  ['portrait with keyframes', movedUp(start(PORTRAIT))],
] as const)('every design survives any edits in %s', (_, project) => {
  TEXT_DESIGNS.forEach((design) =>
    SEEDS.forEach((seed) => {
      const random = seeded(seed)
      Array.from({ length: 15 }).reduce<Project>(
        (current) => {
          const atUs = random() * 4_000_000
          const step = pickOne(
            [
              ...blockSteps(random, atUs),
              {
                name: 'apply a design',
                rigid: false,
                run: (value: Project, textId: string) =>
                  apply(value, textId, pickOne(TEXT_DESIGNS, random), atUs),
              },
            ],
            random
          )
          const text = pickOne(current.texts, random)
          const next = step.run(current, text.id)
          expectOpens(next, `${design.id}, seed ${seed}: ${step.name}`)
          if (!step.rigid) return next
          const before = blockShape(current, text.id)
          expect(
            blockShape(next, text.id).every(
              (value, index) => Math.abs(value - (before[index] ?? NaN)) < 1e-6
            )
          ).toBe(true)
          return next
        },
        apply(project, 't', design, 0)
      )
    })
  )
})

test('stacked tags moved up from the bottom can be turned', () => {
  const design = TEXT_DESIGNS.find(({ id }) => id === 'stackedTags')
  if (!design) throw new Error('There is no stackedTags design')
  const project = movedUp(apply(start(LANDSCAPE), 't', design, 0))

  expectOpens(rotateText(project, 't', 90), 'The turn')
})
