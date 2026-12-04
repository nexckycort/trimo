import {
  addFilterSegment,
  deleteFilterSegment,
  MIN_FILTER_SEGMENT_US,
  projectDurationUs,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { strings } from '@/i18n/strings'
import { selectClipAtPlayhead } from '../clip/tools'
import type { Tool } from '../tools/types'
import { FilterPanel } from './filter-panel'
import { FilterSegmentPanel } from './filter-segment-panel'

const SYMBOL = {
  ios: 'camera.filters',
  android: 'photo_filter',
  web: 'photo_filter',
} as const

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
    panel: FilterPanel,
  },
  {
    id: 'filter.kind',
    label: strings.filters.title,
    symbol: SYMBOL,
    scope: 'filter',
    order: 100,
    panel: FilterSegmentPanel,
  },
  {
    id: 'filter.delete',
    label: strings.common.delete,
    symbol: { ios: 'trash', android: 'delete', web: 'delete' },
    scope: 'filter',
    order: 1000,
    tone: 'destructive',
    onPress: (context) => {
      const id = context.selection?.id
      if (!id) return
      context.edit((current) => deleteFilterSegment(current, id))
      context.select(null)
    },
  },
]
