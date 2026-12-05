import type { PlacedClip } from '@trimo/core'
import { type SharedValue, useDerivedValue } from 'react-native-reanimated'
import type { useAudioLane } from '../audio/use-audio-lane'
import type { useMarkerSnap } from '../beats/use-marker-snap'
import { cutoutProgress } from '../cutout/cutout-store'
import type { useFilterLane } from '../filters/use-filter-lane'
import type { useOverlayLane } from '../overlay/use-overlay-lane'
import type { useTextLane } from '../text/use-text-lane'
import type { useReverseProgress } from '../timing/reverse-store'
import type { useClipReorder } from '../timing/use-clip-reorder'
import type { useThumbnails } from '../use-thumbnails'
import { drawTimeline, useTimelinePaints } from './draw-timeline'
import {
  appliedTrimDeltaUs,
  type TimelineLayout,
  type TrimGrab,
} from './geometry'

export const useTimelinePicture = (input: {
  layout: TimelineLayout
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  trimViewUs: SharedValue<number | null>
  trimGrab: SharedValue<TrimGrab>
  trimDeltaUs: SharedValue<number>
  drawnClips: SharedValue<PlacedClip[]>
  thumbnails: ReturnType<typeof useThumbnails>
  selectedIndex: number
  selectedCutIndex: number
  reorder: ReturnType<typeof useClipReorder>['reorder']
  reversing: ReturnType<typeof useReverseProgress>
  overlay: ReturnType<typeof useOverlayLane>
  audio: ReturnType<typeof useAudioLane>
  text: ReturnType<typeof useTextLane>
  filter: ReturnType<typeof useFilterLane>
  markersUs: ReturnType<typeof useMarkerSnap>['markersUs']
}) => {
  const paints = useTimelinePaints()
  const size = input.size
  const playheadUs = input.playheadUs
  const pxPerSecond = input.pxPerSecond
  const trimViewUs = input.trimViewUs
  const trimGrab = input.trimGrab
  const trimDeltaUs = input.trimDeltaUs
  const drawnClips = input.drawnClips
  const thumbnails = input.thumbnails
  const selectedIndex = input.selectedIndex
  const selectedCutIndex = input.selectedCutIndex
  const reorder = input.reorder
  const reversing = input.reversing
  const markersUs = input.markersUs
  const overlays = input.overlay.drawn
  const overlayRows = input.overlay.drawnRows
  const overlayDrag = input.overlay.drag
  const selectedOverlayIndex = input.overlay.selectedIndex
  const audioClips = input.audio.drawn
  const audioRows = input.audio.drawnRows
  const audioDrag = input.audio.drag
  const selectedAudioIndex = input.audio.selectedIndex
  const texts = input.text.drawn
  const textRows = input.text.drawnRows
  const layout = input.layout
  const textDrag = input.text.drag
  const selectedTextIndex = input.text.selectedIndex
  const filters = input.filter.drawn
  const filterLabels = input.filter.drawnLabels
  const filterDrag = input.filter.drag
  const selectedFilterIndex = input.filter.selectedIndex

  return useDerivedValue(() => {
    const width = size.get().width
    const viewUs = trimViewUs.get()
    const grab = trimGrab.get()
    const placed = drawnClips.get()
    paints.bounds.setXYWH(0, 0, width, layout.height)
    const canvas = paints.recorder.beginRecording(paints.bounds)
    drawTimeline(canvas, {
      width,
      layout,
      viewUs: viewUs ?? playheadUs.get(),
      pxPerSecond: pxPerSecond.get(),
      clips: placed,
      thumbnails: thumbnails.get(),
      selectedIndex,
      selectedCutIndex,
      trim: {
        index: grab.index,
        edge: grab.edge,
        deltaUs: appliedTrimDeltaUs(grab, placed, trimDeltaUs.get()),
      },
      reorder: reorder.get(),
      reversing: reversing.get(),
      cuttingOut: cutoutProgress.get(),
      overlays: overlays.get(),
      overlayRows: overlayRows.get(),
      selectedOverlayIndex,
      overlayDrag: overlayDrag.get(),
      audioClips: audioClips.get(),
      audioRows: audioRows.get(),
      selectedAudioIndex,
      audioDrag: audioDrag.get(),
      texts: texts.get(),
      textRows: textRows.get(),
      selectedTextIndex,
      textDrag: textDrag.get(),
      filters: filters.get(),
      filterLabels: filterLabels.get(),
      selectedFilterIndex,
      filterDrag: filterDrag.get(),
      markersUs: markersUs.get(),
      paints,
    })
    return paints.recorder.finishRecordingAsPicture()
  }, [
    selectedIndex,
    selectedCutIndex,
    selectedOverlayIndex,
    selectedAudioIndex,
    selectedTextIndex,
    selectedFilterIndex,
    layout,
    paints,
  ])
}
