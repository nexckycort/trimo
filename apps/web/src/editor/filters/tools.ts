import {
  addFilterSegment,
  clipAtTime,
  deleteFilterSegment,
  MIN_FILTER_SEGMENT_US,
  projectDurationUs,
} from '@trimo/core'
import DeleteIcon from '~icons/material-symbols/delete-outline'
import LayersIcon from '~icons/material-symbols/layers'
import MovieIcon from '~icons/material-symbols/movie'
import PhotoFilterIcon from '~icons/material-symbols/photo-filter'
import { strings } from '@/i18n/strings'
import type { Tool } from '../tools/types'
import { FilterPanel } from './filter-panel'
import { FilterSegmentPanel } from './filter-segment-panel'

export const filterTools: Tool[] = [
  {
    id: 'filters',
    label: strings.filters.title,
    icon: PhotoFilterIcon,
    scope: 'root',
    order: 500,
    isEnabled: (state) => state.project.clips.length > 0,
    menu: 'menu:filters',
  },
  {
    id: 'filters.add',
    label: strings.filters.addLayer,
    icon: LayersIcon,
    scope: 'menu:filters',
    order: 100,
    shortcut: ['a'],
    isEnabled: (state) =>
      projectDurationUs(state.project) >= MIN_FILTER_SEGMENT_US,
    onPress: (context) => {
      const filterId = crypto.randomUUID()
      context.edit((current) =>
        addFilterSegment(current, filterId, context.playheadUs, 'vivid')
      )
      context.select({ scope: 'filter', id: filterId })
      context.openPanel('filter.kind')
    },
  },
  {
    id: 'filters.clip',
    label: strings.filters.clipFilter,
    icon: MovieIcon,
    scope: 'menu:filters',
    order: 200,
    shortcut: ['c'],
    onPress: (context) => {
      const clip =
        clipAtTime(context.project, context.playheadUs) ??
        context.project.clips.at(-1)
      if (!clip) return
      context.select({ scope: 'clip', id: clip.id })
      context.openPanel('clip.filters')
    },
  },
  {
    id: 'clip.filters',
    label: strings.filters.title,
    icon: PhotoFilterIcon,
    scope: 'clip',
    order: 400,
    shortcut: ['g'],
    panel: FilterPanel,
  },
  {
    id: 'filter.kind',
    label: strings.filters.title,
    icon: PhotoFilterIcon,
    scope: 'filter',
    order: 100,
    shortcut: ['g'],
    panel: FilterSegmentPanel,
  },
  {
    id: 'filter.delete',
    label: strings.common.delete,
    icon: DeleteIcon,
    scope: 'filter',
    order: 1000,
    shortcut: ['delete', 'backspace'],
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteFilterSegment(current, id))
      context.select(null)
    },
  },
]
