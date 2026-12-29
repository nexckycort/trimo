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
import {
  drawPlayhead,
  drawTimeline,
  drawTimelineOverlay,
} from './draw-timeline'
import {
  appliedTrimDeltaUs,
  MAX_PICTURE_STRETCH,
  pictureMargin,
  pxToUs,
  type TimelineLayout,
  type TrimGrab,
  usToPx,
} from './geometry'
import { useTimelinePaints } from './timeline-paints'
import type { useDrawnTrack } from './use-drawn-track'
import type { useThumbnailDetail } from './use-thumbnail-detail'

export const useTimelinePicture = (input: {
  layout: TimelineLayout
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  pxPerSecond: SharedValue<number>
  draggingLane: SharedValue<boolean>
  zooming: SharedValue<boolean>
  fps: number
  track: ReturnType<typeof useDrawnTrack>['info']
  trimViewUs: SharedValue<number | null>
  trimGrab: SharedValue<TrimGrab>
  trimDeltaUs: SharedValue<number>
  drawnClips: SharedValue<PlacedClip[]>
  thumbnails: ReturnType<typeof useThumbnails>
  detail: ReturnType<typeof useThumbnailDetail>
  unavailable: Readonly<Record<string, true>>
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
  const draggingLane = input.draggingLane
  const zooming = input.zooming
  const fps = input.fps
  const track = input.track
  const trimViewUs = input.trimViewUs
  const trimGrab = input.trimGrab
  const trimDeltaUs = input.trimDeltaUs
  const drawnClips = input.drawnClips
  const thumbnails = input.thumbnails
  const detail = input.detail
  const unavailable = input.unavailable
  const reorder = input.reorder
  const reversing = input.reversing
  const markersUs = input.markersUs
  const overlays = input.overlay.drawn
  const overlayRows = input.overlay.drawnRows
  const overlayDrag = input.overlay.drag
  const selectedOverlayIndex = input.overlay.selectedIndex
  const audioClips = input.audio.drawn
  const audioDrag = input.audio.drag
  const waveforms = input.audio.waveforms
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

  const selectedDurationUs = useDerivedValue(() => {
    const placed = drawnClips.get()
    const selectedIndex = track.get().selectedIndex
    const clip = placed[selectedIndex]
    if (!clip) return 0
    const grab = trimGrab.get()
    return (
      clip.endUs -
      clip.startUs +
      (grab.index === selectedIndex
        ? appliedTrimDeltaUs(grab, placed, trimDeltaUs.get()) *
          (grab.edge === 'end' ? 1 : -1)
        : 0)
    )
  }, [track])

  const durationLabel = useDerivedValue(() => {
    const text = `${(selectedDurationUs.get() / 1_000_000).toFixed(1)}s`
    return { text, width: paints.labelFont.measureText(text).width + 8 }
  }, [paints])

  const anchorUs = useSharedValue(0)
  const reachUs = useSharedValue(0)
  const drawnPxPerSecond = useSharedValue(() => pxPerSecond.get())

  const live = useDerivedValue(
    () =>
      trimViewUs.get() !== null ||
      reorder.get().index >= 0 ||
      draggingLane.get() ||
      (drawnClips.get()[track.get().selectedIndex]?.keyframes.length ?? 0) >
        0 ||
      (overlays.get()[selectedOverlayIndex]?.keyframes.length ?? 0) > 0 ||
      (texts.get()[selectedTextIndex]?.keyframes.length ?? 0) > 0,
    [track, selectedOverlayIndex, selectedTextIndex]
  )

  const moveAnchor = (us: number) => {
    'worklet'
    if (Math.abs(us - anchorUs.get()) > reachUs.get()) anchorUs.set(us)
  }

  useAnimatedReaction(
    () => {
      const scale = pxPerSecond.get()
      const width = size.get().width
      return live.get() || zooming.get() ? 0 : pxToUs(width / 2, scale)
    },
    (reach) => {
      const scale = pxPerSecond.get()
      const stretch = scale / drawnPxPerSecond.get()
      if (
        live.get() ||
        !zooming.get() ||
        stretch > MAX_PICTURE_STRETCH ||
        stretch < 1 / MAX_PICTURE_STRETCH
      )
        drawnPxPerSecond.set(scale)
      reachUs.set(reach)
      moveAnchor(playheadUs.get())
    }
  )

  useAnimatedReaction(
    () => playheadUs.get(),
    (us) => moveAnchor(us)
  )

  const content = useDerivedValue(() => {
    const screen = size.get().width
    const windowed = !live.get()
    const margin = windowed ? pictureMargin(screen, zooming.get()) : 0
    const scale = drawnPxPerSecond.get()
    const width = screen + margin * 2
    const viewUs = trimViewUs.get() ?? anchorUs.get()
    const grab = trimGrab.get()
    const placed = drawnClips.get()
    const info = track.get()
    paints.bounds.setXYWH(0, 0, width, layout.height)
    const canvas = paints.recorder.beginRecording(paints.bounds)
    drawTimeline(canvas, {
      width,
      layout,
      viewUs,
      windowed,
      pxPerSecond: scale,
      fps,
      durationUs: info.durationUs,
      clips: placed,
      thumbnails: thumbnails.get(),
      detail: detail.get(),
      unavailable,
      selectedIndex: info.selectedIndex,
      selectedCutIndex: info.selectedCutIndex,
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
      selectedAudioIndex,
      audioDrag: audioDrag.get(),
      waveforms: waveforms.get(),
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
      durationLabel: durationLabel.get(),
    })
    return {
      picture: paints.recorder.finishRecordingAsPicture(),
      playheadOnly: info.selectedIndex < 0 && filters.get().length === 0,
      viewUs,
      margin,
      windowed,
      scale,
    }
  }, [
    track,
    selectedOverlayIndex,
    selectedAudioIndex,
    selectedTextIndex,
    selectedFilterIndex,
    unavailable,
    layout,
    paints,
    fps,
  ])

  return useDerivedValue(() => {
    const drawn = content.get()
    const width = size.get().width
    const scale = pxPerSecond.get()
    const viewUs = trimViewUs.get() ?? playheadUs.get()
    paints.frameBounds.setXYWH(0, 0, width, layout.height)
    const canvas = paints.frameRecorder.beginRecording(paints.frameBounds)
    canvas.save()
    const stretch = scale / drawn.scale
    canvas.translate(
      usToPx(drawn.viewUs - viewUs, scale) +
        width / 2 -
        (width / 2 + drawn.margin) * stretch,
      0
    )
    if (stretch !== 1) canvas.scale(stretch, 1)
    canvas.drawPicture(drawn.picture)
    canvas.restore()
    if (!drawn.windowed) return paints.frameRecorder.finishRecordingAsPicture()
    if (drawn.playheadOnly) {
      drawPlayhead(canvas, width, layout.height, paints)
      return paints.frameRecorder.finishRecordingAsPicture()
    }
    drawTimelineOverlay(canvas, {
      width,
      layout,
      viewUs,
      pxPerSecond: scale,
      filters: filters.get(),
      filterLabels: filterLabels.get(),
      clips: drawnClips.get(),
      selectedIndex: track.get().selectedIndex,
      trim: {
        index: trimGrab.get().index,
        edge: trimGrab.get().edge,
        deltaUs: appliedTrimDeltaUs(
          trimGrab.get(),
          drawnClips.get(),
          trimDeltaUs.get()
        ),
      },
      paints,
      durationLabel: durationLabel.get(),
    })
    return paints.frameRecorder.finishRecordingAsPicture()
  }, [layout, paints, track])
}
