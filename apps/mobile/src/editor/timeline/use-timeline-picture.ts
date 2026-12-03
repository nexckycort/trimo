import { Skia } from '@shopify/react-native-skia'
import type { PlacedClip } from '@trimo/core'
import { type SharedValue, useDerivedValue } from 'react-native-reanimated'
import type { useAudioLane } from '../audio/use-audio-lane'
import type { useMarkerSnap } from '../beats/use-marker-snap'
import { cutoutProgress } from '../cutout/cutout-store'
import type { useOverlayLane } from '../overlay/use-overlay-lane'
import type { useTextLane } from '../text/use-text-lane'
import type { useReverseProgress } from '../timing/reverse-store'
import type { useClipReorder } from '../timing/use-clip-reorder'
import type { useThumbnails } from '../use-thumbnails'
import { drawTimeline, useTimelinePaints } from './draw-timeline'
import { appliedTrimDeltaUs, TIMELINE_HEIGHT, type TrimGrab } from './geometry'

export const useTimelinePicture = (input: {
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
  const overlayDrag = input.overlay.drag
  const selectedOverlayIndex = input.overlay.selectedIndex
  const audioClips = input.audio.drawn
  const audioDrag = input.audio.drag
  const selectedAudioIndex = input.audio.selectedIndex
  const texts = input.text.drawn
  const textDrag = input.text.drag
  const selectedTextIndex = input.text.selectedIndex

  return useDerivedValue(() => {
    const width = size.get().width
    const viewUs = trimViewUs.get()
    const grab = trimGrab.get()
    const placed = drawnClips.get()
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(
      Skia.XYWHRect(0, 0, width, TIMELINE_HEIGHT)
    )
    drawTimeline(canvas, {
      width,
      height: TIMELINE_HEIGHT,
      viewUs: viewUs ?? playheadUs.get(),
      showPlayhead: viewUs === null,
      pxPerSecond: pxPerSecond.get(),
      clips: placed,
      thumbnails,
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
      selectedOverlayIndex,
      overlayDrag: overlayDrag.get(),
      audioClips: audioClips.get(),
      selectedAudioIndex,
      audioDrag: audioDrag.get(),
      texts: texts.get(),
      selectedTextIndex,
      textDrag: textDrag.get(),
      markersUs: markersUs.get(),
      paints,
    })
    return recorder.finishRecordingAsPicture()
  }, [
    thumbnails,
    selectedIndex,
    selectedCutIndex,
    selectedOverlayIndex,
    selectedAudioIndex,
    selectedTextIndex,
    paints,
  ])
}
