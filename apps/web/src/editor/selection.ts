import { filterSegmentsOf, type Project, timelineTextId } from '@trimo/core'
import type { SelectionLane, TimelineSelection } from './timeline/scene'

export type SelectionScope = SelectionLane

export type Selection = { scope: SelectionScope; id: string }

export const isSelectable = (project: Project, selection: Selection) =>
  ITEMS[selection.scope](project).some((item) => item.id === selection.id)

const ITEMS = {
  clip: (project: Project) => project.clips,
  transition: (project: Project) => project.clips.slice(0, -1),
  audio: (project: Project) => project.audioClips,
  text: (project: Project) => project.texts,
  overlay: (project: Project) => project.overlays,
  filter: filterSegmentsOf,
}

export const toTimelineSelection = (
  project: Project,
  selection: Selection | null
): TimelineSelection =>
  selection && {
    lane: selection.scope,
    id:
      selection.scope === 'text'
        ? timelineTextId(project.texts, selection.id)
        : selection.id,
  }

export const fromTimelineSelection = (
  selection: TimelineSelection
): Selection | null =>
  selection ? { scope: selection.lane, id: selection.id } : null
