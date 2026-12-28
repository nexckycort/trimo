import type { Project } from './project.ts'

export type Change =
  | 'split'
  | 'delete'
  | 'add'
  | 'move'
  | 'trim'
  | 'transform'
  | 'volume'
  | 'look'
  | 'speed'
  | 'text'
  | 'edit'

type Item = { id: string }

const NONE: readonly Item[] = []

export const describeChange = (before: Project, after: Project): Change => {
  const lanes = [
    [before.clips, after.clips],
    [before.texts, after.texts],
    [before.audioClips, after.audioClips],
    [before.overlays, after.overlays],
    [before.filters ?? NONE, after.filters ?? NONE],
    [before.markers, after.markers],
  ] as const
  const changes = lanes
    .filter(([from, to]) => from !== to)
    .map(([from, to]) => laneChange(from, to))
  if (changes.includes('delete') && changes.includes('add')) return 'move'
  return changes.find((change) => change !== 'edit') ?? 'edit'
}

const laneChange = (from: readonly Item[], to: readonly Item[]): Change => {
  const fromIds = new Set(from.map((item) => item.id))
  const toIds = new Set(to.map((item) => item.id))
  const added = to.filter((item) => !fromIds.has(item.id)).length
  const removed = from.filter((item) => !toIds.has(item.id)).length
  const changed = to.filter((item) => {
    const previous = from.find((candidate) => candidate.id === item.id)
    return previous !== undefined && previous !== item
  })
  if (added === removed + 1 && (removed === 1 || changed.length > 0))
    return 'split'
  if (removed > 0 && added === 0) return 'delete'
  if (added > 0) return 'add'
  const first = changed[0]
  if (!first)
    return from.some((item, index) => item.id !== to[index]?.id)
      ? 'move'
      : 'edit'
  return fieldChange(
    from.find((candidate) => candidate.id === first.id)!,
    first
  )
}

const fieldChange = (from: Item, to: Item): Change => {
  const before: Record<string, unknown> = from
  const after: Record<string, unknown> = to
  const keys = Object.keys({ ...before, ...after }).filter(
    (key) => before[key] !== after[key]
  )
  if (keys.length === 0) return 'edit'
  if (keys.includes('speed')) return 'speed'
  if (
    keys.every((key) => key === 'startUs' || key === 'endUs' || key === 'track')
  )
    return sameLength(before, after) ? 'move' : 'trim'
  if (keys.some((key) => TRIM_KEYS.has(key))) return 'trim'
  if (keys.some((key) => TRANSFORM_KEYS.has(key))) return 'transform'
  if (keys.some((key) => VOLUME_KEYS.has(key))) return 'volume'
  if (keys.some((key) => LOOK_KEYS.has(key))) return 'look'
  if (keys.some((key) => TEXT_KEYS.has(key))) return 'text'
  return 'edit'
}

const sameLength = (
  before: Record<string, unknown>,
  after: Record<string, unknown>
) =>
  before.endUs === undefined ||
  Number(before.endUs) - Number(before.startUs) ===
    Number(after.endUs) - Number(after.startUs)

const TRANSFORM_KEYS = new Set([
  'transform',
  'crop',
  'flipX',
  'flipY',
  'keyframes',
  'x',
  'y',
  'size',
  'rotation',
])
const TRIM_KEYS = new Set(['inUs', 'outUs', 'startUs', 'endUs'])
const VOLUME_KEYS = new Set(['volume', 'fadeInUs', 'fadeOutUs'])
const LOOK_KEYS = new Set([
  'filter',
  'effect',
  'stabilize',
  'filterIntensity',
  'adjust',
  'lut',
  'kind',
  'intensity',
  'chroma',
  'mask',
  'blend',
])
const TEXT_KEYS = new Set([
  'text',
  'spans',
  'highlight',
  'font',
  'color',
  'background',
  'align',
  'stroke',
  'shadow',
])
