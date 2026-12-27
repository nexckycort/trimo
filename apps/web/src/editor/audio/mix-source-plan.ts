import { type Project, toEngineTimeline, MIX_RATE } from '@trimo/core'
import { audioSchedule } from '@trimo/web-engine/audio'

export function mixPlan(project: Project) {
  const timeline = toEngineTimeline(
    project,
    {},
    {},
    { allowAudioWithoutMain: true }
  )
  const spans = audioSchedule(timeline, MIX_RATE)
  const uris = [...new Set(spans.map((span) => span.uri))]
  const key = JSON.stringify(
    [timeline.durationUs, spans],
    (_, value: unknown) =>
      value instanceof Float64Array ? Array.from(value) : value
  )
  return { timeline, uris, key }
}
