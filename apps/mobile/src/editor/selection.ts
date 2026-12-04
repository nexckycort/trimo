import { filterSegmentsOf, type Project } from '@trimo/core'

export type SelectionScope =
  | 'clip'
  | 'audio'
  | 'text'
  | 'overlay'
  | 'transition'
  | 'filter'

export type Selection = { scope: SelectionScope; id: string }

export type SelectionIds = {
  selectedClipId: string | null
  selectedAudioClipId: string | null
  selectedTextId: string | null
  selectedOverlayId: string | null
  selectedTransitionId: string | null
  selectedFilterId: string | null
}

export const NOTHING_SELECTED: SelectionIds = {
  selectedClipId: null,
  selectedAudioClipId: null,
  selectedTextId: null,
  selectedOverlayId: null,
  selectedTransitionId: null,
  selectedFilterId: null,
}

export const selectionOf = (
  project: Project,
  ids: SelectionIds
): Selection | null => {
  const cached = selections.get(project)
  if (cached && ID_KEYS.every((key) => cached.ids[key] === ids[key]))
    return cached.selection
  const selection = findSelection(project, ids)
  selections.set(project, {
    ids: {
      selectedClipId: ids.selectedClipId,
      selectedAudioClipId: ids.selectedAudioClipId,
      selectedTextId: ids.selectedTextId,
      selectedOverlayId: ids.selectedOverlayId,
      selectedTransitionId: ids.selectedTransitionId,
      selectedFilterId: ids.selectedFilterId,
    },
    selection,
  })
  return selection
}

const findSelection = (
  project: Project,
  ids: SelectionIds
): Selection | null => {
  if (has(project.clips, ids.selectedClipId))
    return { scope: 'clip', id: ids.selectedClipId }
  if (has(project.audioClips, ids.selectedAudioClipId))
    return { scope: 'audio', id: ids.selectedAudioClipId }
  if (has(project.texts, ids.selectedTextId))
    return { scope: 'text', id: ids.selectedTextId }
  if (has(project.overlays, ids.selectedOverlayId))
    return { scope: 'overlay', id: ids.selectedOverlayId }
  if (
    has(project.clips, ids.selectedTransitionId) &&
    project.clips.at(-1)?.id !== ids.selectedTransitionId
  )
    return { scope: 'transition', id: ids.selectedTransitionId }
  if (has(filterSegmentsOf(project), ids.selectedFilterId))
    return { scope: 'filter', id: ids.selectedFilterId }
  return null
}

const selections = new WeakMap<
  Project,
  { ids: SelectionIds; selection: Selection | null }
>()

export const selectionIds = (selection: Selection | null): SelectionIds => {
  if (!selection) return NOTHING_SELECTED
  return {
    ...NOTHING_SELECTED,
    [SELECTION_KEYS[selection.scope]]: selection.id,
  }
}

const SELECTION_KEYS = {
  clip: 'selectedClipId',
  audio: 'selectedAudioClipId',
  text: 'selectedTextId',
  overlay: 'selectedOverlayId',
  transition: 'selectedTransitionId',
  filter: 'selectedFilterId',
} as const

const ID_KEYS = Object.values(SELECTION_KEYS)

const has = (
  items: readonly { id: string }[],
  id: string | null
): id is string => id !== null && items.some((item) => item.id === id)
