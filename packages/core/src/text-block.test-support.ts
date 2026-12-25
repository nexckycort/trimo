import { CANVAS_RATIOS, setCanvasRatio } from './canvas.ts'
import { placeLinkedTexts, resizeLinkedTexts } from './caption-group.ts'
import {
  addKeyframe,
  evaluateTextPlacement,
  removeKeyframe,
} from './keyframes.ts'
import type { Project } from './project.ts'
import { blockMembers } from './text-block.ts'
import { setTextPlacementAt } from './text-placement.ts'
import {
  duplicateText,
  moveText,
  rotateText,
  splitText,
  trimText,
} from './text.ts'

export const seeded = (seed: number) => {
  const state = { value: seed }
  return () => {
    state.value = (state.value + 0x6d2b79f5) | 0
    const mixed = Math.imul(state.value ^ (state.value >>> 15), state.value | 1)
    const next = mixed ^ (mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61))
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

export const pickOne = <T>(items: readonly T[], random: () => number): T => {
  const item = items[Math.floor(random() * items.length)]
  if (item === undefined) throw new Error('There is nothing to pick from')
  return item
}

const target = (id: string) => ({ kind: 'text', id }) as const

export type BlockStep = {
  name: string
  rigid: boolean
  run: (project: Project, textId: string) => Project
}

export const blockSteps = (
  random: () => number,
  atUs: number
): readonly BlockStep[] => {
  const place = () => ({ x: random() * 3 - 1, y: random() * 3 - 1 })
  const degrees = random() * 720 - 360
  const size = random() * 0.8
  const id = `copy-${random()}`
  const ratio = pickOne(CANVAS_RATIOS, random)
  return [
    {
      name: `rotate ${degrees}`,
      rigid: true,
      run: (project, textId) => rotateText(project, textId, degrees),
    },
    {
      name: 'move',
      rigid: true,
      run: (project, textId) =>
        setTextPlacementAt(project, textId, atUs, place()),
    },
    {
      name: `scale ${size}`,
      rigid: true,
      run: (project, textId) =>
        setTextPlacementAt(project, textId, atUs, { size }),
    },
    {
      name: `gesture ${degrees} ${size}`,
      rigid: true,
      run: (project, textId) =>
        placeLinkedTexts(project, textId, atUs, {
          ...place(),
          size,
          rotation: degrees,
        }),
    },
    {
      name: 'add keyframe',
      rigid: true,
      run: (project, textId) => addKeyframe(project, target(textId), atUs),
    },
    {
      name: 'remove keyframe',
      rigid: true,
      run: (project, textId) => removeKeyframe(project, target(textId), atUs),
    },
    {
      name: 'duplicate',
      rigid: true,
      run: (project, textId) => duplicateText(project, textId, id),
    },
    {
      name: 'split',
      rigid: true,
      run: (project, textId) => splitText(project, textId, atUs, id),
    },
    {
      name: 'trim',
      rigid: true,
      run: (project, textId) => trimText(project, textId, 'end', -200_000),
    },
    {
      name: 'shift',
      rigid: true,
      run: (project, textId) => moveText(project, textId, atUs / 2),
    },
    {
      name: `resize one ${size}`,
      rigid: false,
      run: (project, textId) => resizeLinkedTexts(project, textId, atUs, size),
    },
    {
      name: `canvas ${ratio}`,
      rigid: false,
      run: (project) => setCanvasRatio(project, ratio),
    },
  ]
}

const TIMES = [0, 0.3, 0.5, 0.8, 1]

export const blockShape = (project: Project, textId: string) => {
  const members = blockMembers(project.texts, textId)
  return TIMES.flatMap((part) => {
    const spots = members.map((member) =>
      evaluateTextPlacement(
        member,
        member.startUs + (member.endUs - member.startUs) * part
      )
    )
    const [lead] = spots
    if (!lead) return []
    return spots.flatMap((spot) => [
      spot.size / lead.size,
      Math.hypot(
        ((spot.x - lead.x) * project.canvas.width) / project.canvas.height,
        spot.y - lead.y
      ) / lead.size,
    ])
  })
}
