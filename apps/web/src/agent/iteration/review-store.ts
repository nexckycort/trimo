import { AgentError } from '@trimo/agent'
import type { Project } from '@trimo/core'
import { Option, Schema } from 'effect'
import { readText, writeText } from '@/storage/opfs'

export type Region = { x: number; y: number; width: number; height: number }
export type Feedback = {
  id: string
  text: string
  timeUs: number
  layerId?: string
  region?: Region
  revision: number
  createdAt: number
  resolved: boolean
}
type Review = { version: 1; feedback: Feedback[] }
const RegionSchema = Schema.Struct({
  x: Schema.Number,
  y: Schema.Number,
  width: Schema.Number,
  height: Schema.Number,
})
const FeedbackSchema = Schema.Struct({
  id: Schema.String,
  text: Schema.String,
  timeUs: Schema.Int,
  layerId: Schema.optionalKey(Schema.String),
  region: Schema.optionalKey(RegionSchema),
  revision: Schema.Int,
  createdAt: Schema.Number,
  resolved: Schema.Boolean,
})
const ReviewSchema = Schema.Struct({
  version: Schema.Literal(1),
  feedback: Schema.Array(FeedbackSchema),
})
const decodeReview = Schema.decodeUnknownOption(
  Schema.fromJsonString(ReviewSchema)
)
const pending = new Map<string, Promise<unknown>>()
const listeners = new Set<() => void>()
const path = (id: string) => `projects/${encodeURIComponent(id)}.review`
export const subscribeReviews = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export async function readReview(id: string): Promise<Review> {
  const raw = await readText(path(id))
  if (!raw) return { version: 1, feedback: [] }
  return Option.match(decodeReview(raw), {
    onNone: () => {
      throw new AgentError('invalid', 'Review sidecar is unreadable')
    },
    onSome: (review) => ({
      version: 1 as const,
      feedback: review.feedback.map((f) => ({ ...f })),
    }),
  })
}
export function updateReview<T>(
  id: string,
  change: (review: Review) => T
): Promise<T> {
  const task = (pending.get(id) ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      const review = await readReview(id),
        result = change(review)
      const data = JSON.stringify(review)
      if (data.length > 24 * 1024 * 1024)
        throw new AgentError('invalid', 'Review storage limit reached')
      await writeText(path(id), data)
      listeners.forEach((l) => l())
      return result
    })
  pending.set(id, task)
  void task
    .finally(() => {
      if (pending.get(id) === task) pending.delete(id)
    })
    .catch(() => undefined)
  return task
}
export function addFeedback(
  project: Project,
  revision: number,
  input: Omit<Feedback, 'id' | 'createdAt' | 'resolved' | 'revision'>
) {
  if (!input.text.trim() || input.text.length > 4000)
    throw new AgentError('bad_request', 'Feedback must be 1–4000 characters')
  const r = input.region
  if (
    r &&
    (![r.x, r.y, r.width, r.height].every(
      (v) => Number.isFinite(v) && v >= 0 && v <= 1
    ) ||
      r.x + r.width > 1.000001 ||
      r.y + r.height > 1.000001 ||
      r.width <= 0 ||
      r.height <= 0)
  )
    throw new AgentError('bad_request', 'Invalid feedback region')
  return updateReview(project.id, (review) => {
    if (review.feedback.length >= 1000)
      throw new AgentError('invalid', 'Feedback limit reached')
    const item: Feedback = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: Date.now(),
      revision,
      resolved: false,
    }
    review.feedback.push(item)
    return item
  })
}
export function setFeedbackResolved(
  projectId: string,
  id: string,
  resolved: boolean
) {
  return updateReview(projectId, (review) => {
    const item = review.feedback.find((f) => f.id === id)
    if (!item) throw new AgentError('not_found', 'Feedback not found')
    item.resolved = resolved
    return item
  })
}
export function diffProjects(before: Project, after: Project) {
  const groups = [
    'clips',
    'texts',
    'overlays',
    'audioClips',
    'markers',
    'filters',
  ] as const
  return {
    groups: groups.map((group) => {
      const a = new Map((before[group] ?? []).map((x) => [x.id, x])),
        b = new Map((after[group] ?? []).map((x) => [x.id, x]))
      return {
        group,
        added: [...b.keys()].filter((id) => !a.has(id)),
        removed: [...a.keys()].filter((id) => !b.has(id)),
        changed: [...b.keys()].filter(
          (id) =>
            a.has(id) && JSON.stringify(a.get(id)) !== JSON.stringify(b.get(id))
        ),
        orderChanged:
          JSON.stringify([...a.keys()]) !== JSON.stringify([...b.keys()]),
      }
    }),
    canvasChanged:
      JSON.stringify(before.canvas) !== JSON.stringify(after.canvas),
    backgroundChanged:
      JSON.stringify(before.background) !== JSON.stringify(after.background),
    audioTracksChanged:
      JSON.stringify(before.audioTracks) !==
        JSON.stringify(after.audioTracks) ||
      before.mainTrackMuted !== after.mainTrackMuted,
    assetsChanged:
      JSON.stringify(before.assets) !== JSON.stringify(after.assets),
    lutsChanged: JSON.stringify(before.luts) !== JSON.stringify(after.luts),
  }
}
