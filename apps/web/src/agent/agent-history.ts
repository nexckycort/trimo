import type { Project } from '@trimo/core'

export type ChangedEntity = { key: string; id: string; kind: string }

export const changedEntities = (before: Project, after: Project) => {
  const left: Record<string, unknown> = before
  const right: Record<string, unknown> = after
  return [...new Set([...Object.keys(left), ...Object.keys(right)])]
    .filter((key) => key !== 'updatedAt')
    .flatMap((key): ChangedEntity[] => {
      const previous = left[key]
      const next = right[key]
      if (previous === next) return []
      if (Array.isArray(previous) && Array.isArray(next))
        return changedArray(key, previous, next)
      if (isRecord(previous) && isRecord(next))
        return changedRecord(key, previous, next)
      return JSON.stringify(previous) === JSON.stringify(next)
        ? []
        : [{ key: `$${key}`, id: `$${key}`, kind: key }]
    })
}

export const touchedIds = (entities: readonly ChangedEntity[]) => [
  ...new Set(
    entities.filter((entity) => !entity.id.startsWith('$')).map(({ id }) => id)
  ),
]

export const restoreEntities = (
  before: Project,
  current: Project,
  entities: readonly ChangedEntity[]
): Project => {
  const previousFields: Record<string, unknown> = before
  const presentFields: Record<string, unknown> = current
  const keys = new Set(entities.map(({ key }) => key))
  const restored = Object.fromEntries(
    Object.entries(previousFields).flatMap(([key, previous]) => {
      const present = presentFields[key]
      const ids = new Set(
        entities.filter((entity) => entity.kind === key).map(({ id }) => id)
      )
      if (Array.isArray(previous) && Array.isArray(present))
        return ids.size ? [[key, restoreArray(previous, present, ids)]] : []
      if (isRecord(previous) && isRecord(present))
        return ids.size ? [[key, restoreRecord(previous, present, ids)]] : []
      return keys.has(`$${key}`) ? [[key, previous]] : []
    })
  )
  return { ...current, ...restored }
}

const changedArray = (
  kind: string,
  before: readonly unknown[],
  after: readonly unknown[]
) => {
  const left = new Map(before.flatMap((item) => entityId(item)))
  const right = new Map(after.flatMap((item) => entityId(item)))
  const positions = new Map(
    [...right.keys()]
      .filter((id) => left.has(id))
      .map((id, index) => [id, index])
  )
  let index = 0
  let furthest = -1
  return [...new Set([...left.keys(), ...right.keys()])].flatMap((id) => {
    const position = positions.get(id)
    if (position !== undefined) {
      furthest = Math.max(furthest, position)
      const moved = position !== index || furthest > index
      index++
      if (
        !moved &&
        JSON.stringify(left.get(id)) === JSON.stringify(right.get(id))
      )
        return []
    }
    return [{ key: `${kind}:${id}`, id, kind }]
  })
}

const changedRecord = (
  kind: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>
) =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((id) =>
    JSON.stringify(before[id]) === JSON.stringify(after[id])
      ? []
      : [{ key: `${kind}:${id}`, id, kind }]
  )

const restoreRecord = (
  before: Record<string, unknown>,
  current: Record<string, unknown>,
  ids: Set<string>
) =>
  Object.fromEntries([
    ...Object.entries(current).filter(([id]) => !ids.has(id)),
    ...Object.entries(before).filter(([id]) => ids.has(id)),
  ])

const restoreArray = (
  before: readonly unknown[],
  current: readonly unknown[],
  ids: Set<string>
) => {
  const present = new Set(current.map(entityIdOf))
  const original = new Set(before.map(entityIdOf))
  const replacements = before.filter((item) => {
    const id = entityIdOf(item)
    return ids.has(id) && present.has(id)
  })
  let next = 0
  const result = current.flatMap((item) => {
    const id = entityIdOf(item)
    if (!ids.has(id)) return [item]
    return original.has(id) ? [replacements[next++]] : []
  })
  if (replacements.length === ids.size) return result
  const positions = new Map(
    result.map((item, index) => [entityIdOf(item), index])
  )
  let anchor = result.length
  for (let i = before.length - 1; i >= 0; i--) {
    const item = before[i]
    const id = entityIdOf(item)
    const position = positions.get(id)
    if (position !== undefined) anchor = position
    else if (ids.has(id)) result.splice(anchor, 0, item)
  }
  return result
}

const entityId = (value: unknown): [string, unknown][] => {
  if (!isRecord(value) || typeof value.id !== 'string') return []
  return [[value.id, value]]
}

const entityIdOf = (value: unknown) =>
  isRecord(value) && typeof value.id === 'string' ? value.id : ''

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
