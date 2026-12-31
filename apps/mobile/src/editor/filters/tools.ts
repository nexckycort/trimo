import {
  addFilterSegment,
  canSplitFilterSegment,
  filterSegmentsOf,
  splitFilterSegment,
  deleteFilterSegment,
  MIN_FILTER_SEGMENT_US,
  projectDurationUs,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { strings } from '@/i18n/strings'
import { selectClipAtPlayhead } from '../clip/tools'
import { deleteTool } from '../tools/media-actions'
import type { Tool, ToolState } from '../tools/types'
import { FilterPanel } from './filter-panel'
import { FilterSegmentPanel } from './filter-segment-panel'

const SYMBOL = {
  ios: 'camera.filters',
  android: 'photo_filter',
  web: 'photo_filter',
} as const

const selectedFilter = (state: ToolState) =>
  filterSegmentsOf(state.project).find(
    (filter) => filter.id === state.selection?.id
  )

export const filterTools: Tool[] = [
  {
    id: 'filters',
    label: strings.filters.title,
    symbol: SYMBOL,
    scope: 'root',
    order: 500,
    isEnabled: (state) => state.project.clips.length > 0,
    menu: 'menu:filters',
  },
  {
    id: 'filters.add',
    label: strings.filters.addLayer,
    symbol: {
      ios: 'square.stack.3d.up',
      android: 'layers',
      web: 'layers',
    },
    scope: 'menu:filters',
    order: 100,
    isEnabled: (state) =>
      projectDurationUs(state.project) >= MIN_FILTER_SEGMENT_US,
    onPress: (context) => {
      const filterId = randomUUID()
      context.edit((current) =>
        addFilterSegment(current, filterId, context.playheadUs.get(), 'vivid')
      )
      context.select({ scope: 'filter', id: filterId })
      context.openPanel('filter.kind')
    },
  },
  {
    id: 'filters.clip',
    label: strings.filters.clipFilter,
    symbol: { ios: 'film', android: 'movie', web: 'movie' },
    scope: 'menu:filters',
    order: 200,
    onPress: (context) => {
      if (selectClipAtPlayhead(context)) context.openPanel('clip.filters')
    },
  },
  {
    id: 'clip.filters',
    label: strings.filters.title,
    symbol: SYMBOL,
    scope: 'clip',
    order: 400,
    get panel() {
      return FilterPanel
    },
  },
  {
    id: 'filter.kind',
    label: strings.filters.title,
    symbol: SYMBOL,
    scope: 'filter',
    order: 100,
    get panel() {
      return FilterSegmentPanel
    },
  },
  {
    id: 'filter.split',
    label: strings.editor.split,
    scope: 'filter',
    order: 200,
    symbol: { ios: 'scissors', android: 'content_cut', web: 'content_cut' },
    playheadRanges: (state) => {
      const filter = selectedFilter(state)
      return filter
        ? [
            filter.startUs + MIN_FILTER_SEGMENT_US,
            filter.endUs - MIN_FILTER_SEGMENT_US,
          ]
        : []
    },
    onPress: (context) => {
      const filter = selectedFilter(context)
      const cutUs = Math.round(context.playheadUs.get())
      if (!filter || !canSplitFilterSegment(filter, cutUs)) return
      const id = randomUUID()
      context.edit((project) =>
        splitFilterSegment(project, filter.id, cutUs, id)
      )
      context.select({ scope: 'filter', id })
    },
  },
  deleteTool('filter', 1000, deleteFilterSegment),
]
