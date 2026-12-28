import {
  filterSegmentsOf,
  filterSegmentTrimRangeUs,
  layoutClips,
  moveFilterSegment,
  trimFilterSegment,
} from '@trimo/core'
import { useEffect } from 'react'
import { type SharedValue, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { strings } from '@/i18n/strings'
import { useEditor, useProject } from '../editor-store'
import {
  laneAt,
  type RangeDrag,
  type TimelineLayout,
} from '../timeline/geometry'
import { useRangeDrag } from '../timeline/use-range-drag'

export const useFilterLane = (input: {
  layout: TimelineLayout
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  markersUs: SharedValue<number[]>
}) => {
  const project = useProject()
  const filters = filterSegmentsOf(project)
  const labels = filters.map((filter) => strings.filters.kinds[filter.kind])
  const selectedId = useEditor((state) => state.selectedFilterId)
  const selectFilter = useEditor((state) => state.selectFilter)
  const edit = useEditor((state) => state.edit)
  const drawn = useSharedValue(filters)
  const drawnLabels = useSharedValue(labels)
  const selectedIndex = filters.findIndex((filter) => filter.id === selectedId)
  const selected = filters[selectedIndex]

  useEffect(() => {
    drawn.set(filters)
    drawnLabels.set(labels)
  }, [filters, labels, drawn, drawnLabels])

  const commitDrag = (current: RangeDrag) => {
    const mode = current.mode
    if (!mode) return
    edit((draft) =>
      mode === 'move'
        ? moveFilterSegment(
            draft,
            current.id,
            current.baseStartUs + current.deltaUs
          )
        : trimFilterSegment(draft, current.id, mode, current.deltaUs)
    )
  }

  const rangeDrag = useRangeDrag({
    selected,
    ranges: selected && {
      move: { minUs: -selected.startUs, maxUs: Number.MAX_SAFE_INTEGER },
      start: filterSegmentTrimRangeUs(selected, 'start'),
      end: filterSegmentTrimRangeUs(selected, 'end'),
    },
    edgesUs: selected
      ? [
          ...layoutClips(project.clips).flatMap((clip) => [
            clip.startUs,
            clip.endUs,
          ]),
          ...[...filters, ...project.texts].flatMap((item) =>
            item.id === selectedId ? [] : [item.startUs, item.endUs]
          ),
        ]
      : [],
    size: input.size,
    playheadUs: input.playheadUs,
    pxPerSecond: input.pxPerSecond,
    markersUs: input.markersUs,
    onCommit: commitDrag,
  })

  const grab = (x: number, y: number) => {
    'worklet'
    return rangeDrag.grab(x, laneAt(y, input.layout) === 'filter')
  }

  const tap = (timeUs: number) => {
    'worklet'
    const hit =
      selected && timeUs >= selected.startUs && timeUs < selected.endUs
        ? selected
        : filters.findLast(
            (filter) => timeUs >= filter.startUs && timeUs < filter.endUs
          )
    scheduleOnRN(selectFilter, hit && hit.id !== selected?.id ? hit.id : null)
  }

  return {
    drawn,
    drawnLabels,
    drag: rangeDrag.drag,
    selectedIndex,
    grab,
    isDragging: rangeDrag.isDragging,
    update: rangeDrag.update,
    release: rangeDrag.release,
    tap,
  }
}
