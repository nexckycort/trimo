import type { PlacedClip } from '@trimo/core'
import {
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import type { useAudioLane } from '../audio/use-audio-lane'
import type { useMarkerSnap } from '../beats/use-marker-snap'
import { cutoutProgress } from '../cutout/cutout-store'
import type { useFilterLane } from '../filters/use-filter-lane'
import type { useOverlayLane } from '../overlay/use-overlay-lane'
import type { useTextLane } from '../text/use-text-lane'
import type { useReverseProgress } from '../timing/reverse-store'
import type { useClipReorder } from '../timing/use-clip-reorder'
import type { useThumbnails } from '../use-thumbnails'
import { drawTimeline, drawTimelineOverlay } from './draw-timeline'
import {
  appliedTrimDeltaUs,
  pxToUs,
  type TimelineLayout,
  type TrimGrab,
  usToPx,
} from './geometry'
import { useTimelinePaints } from './timeline-paints'

export const useTimelinePicture = (input: {
  layout: TimelineLayout
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  zooming: SharedValue<boolean>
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
  const zooming = input.zooming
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

  const anchorUs = useSharedValue(0)
  const liveUs = useSharedValue(0)

  const live = useDerivedValue(
    () =>
      zooming.get() ||
      trimViewUs.get() !== null ||
      reorder.get().index >= 0 ||
      overlayDrag.get().mode !== null ||
      audioDrag.get().mode !== null ||
      textDrag.get().mode !== null ||
      filterDrag.get().mode !== null ||
      (drawnClips.get()[selectedIndex]?.keyframes.length ?? 0) > 0 ||
      (overlays.get()[selectedOverlayIndex]?.keyframes.length ?? 0) > 0 ||
      (texts.get()[selectedTextIndex]?.keyframes.length ?? 0) > 0,
    [selectedIndex, selectedOverlayIndex, selectedTextIndex]
  )

  useAnimatedReaction(
    () => ({ us: playheadUs.get(), live: live.get() }),
    (now) => {
      if (now.live) {
        liveUs.set(now.us)
        return
      }
      const reachUs = pxToUs(size.get().width / 2, pxPerSecond.get())
      if (Math.abs(now.us - anchorUs.get()) > reachUs) anchorUs.set(now.us)
    }
  )

  const content = useDerivedValue(() => {
    const screen = size.get().width
    const windowed = !live.get()
    const margin = windowed ? screen : 0
    const width = screen + margin * 2
    const viewUs = windowed
      ? anchorUs.get()
      : (trimViewUs.get() ?? liveUs.get())
    const grab = trimGrab.get()
    const placed = drawnClips.get()
    paints.bounds.setXYWH(0, 0, width, layout.height)
    const canvas = paints.recorder.beginRecording(paints.bounds)
    drawTimeline(canvas, {
      width,
      layout,
      viewUs,
      windowed,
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
    return {
      picture: paints.recorder.finishRecordingAsPicture(),
      viewUs,
      margin,
      windowed,
    }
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

  return useDerivedValue(() => {
    const drawn = content.get()
    const width = size.get().width
    const scale = pxPerSecond.get()
    const viewUs = trimViewUs.get() ?? playheadUs.get()
    paints.frameBounds.setXYWH(0, 0, width, layout.height)
    const canvas = paints.frameRecorder.beginRecording(paints.frameBounds)
    canvas.save()
    canvas.translate(
      usToPx(drawn.viewUs, scale) - usToPx(viewUs, scale) - drawn.margin,
      0
    )
    canvas.drawPicture(drawn.picture)
    canvas.restore()
    if (drawn.windowed)
      drawTimelineOverlay(canvas, {
        width,
        layout,
        viewUs,
        pxPerSecond: scale,
        filters: filters.get(),
        filterLabels: filterLabels.get(),
        paints,
      })
    return paints.frameRecorder.finishRecordingAsPicture()
  }, [layout, paints])
}
