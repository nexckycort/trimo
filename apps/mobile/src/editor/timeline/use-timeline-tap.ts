import type { PlacedClip } from '@trimo/core'
import { useTapGesture } from 'react-native-gesture-handler'
import type { SharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { useAudioLane } from '../audio/use-audio-lane'
import type { useFilterLane } from '../filters/use-filter-lane'
import type { useOverlayLane } from '../overlay/use-overlay-lane'
import type { useTextLane } from '../text/use-text-lane'
import type { useTransitionCuts } from '../transitions/use-transition-cuts'
import { laneAt, pxToUs, type TimelineLayout } from './geometry'
import { clipKeyframeNear } from './keyframes'

const KEYFRAME_HIT_PX = 14

export const useTimelineTap = (input: {
  layout: TimelineLayout
  size: SharedValue<{ width: number; height: number }>
  playheadUs: SharedValue<number>
  playing: SharedValue<boolean>
  pxPerSecond: SharedValue<number>
  drawnClips: SharedValue<PlacedClip[]>
  selected: PlacedClip | undefined
  selectedClipId: string | null
  overlay: ReturnType<typeof useOverlayLane>
  audio: ReturnType<typeof useAudioLane>
  text: ReturnType<typeof useTextLane>
  filter: ReturnType<typeof useFilterLane>
  cuts: ReturnType<typeof useTransitionCuts>
  onSelect: (clipId: string | null) => void
}) => {
  return useTapGesture({
    onDeactivate: (event) => {
      const timeUs =
        input.playheadUs.get() +
        pxToUs(event.x - input.size.get().width / 2, input.pxPerSecond.get())
      const lane = laneAt(event.y, input.layout)
      const keyframeLane =
        lane === 'overlay' ? input.overlay : lane === 'text' ? input.text : null
      const toleranceUs = pxToUs(KEYFRAME_HIT_PX, input.pxPerSecond.get())
      const keyUs = keyframeLane
        ? keyframeLane.keyframeNear(timeUs, toleranceUs, event.y)
        : lane === 'track' && input.selected
          ? clipKeyframeNear(input.selected, timeUs, toleranceUs)
          : null
      if (keyUs !== null && !input.playing.get()) {
        input.playheadUs.set(keyUs)
        return
      }
      if (lane === 'overlay') {
        input.overlay.tap(timeUs, event.y)
        return
      }
      if (lane === 'audio') {
        input.audio.tap(timeUs, event.y)
        return
      }
      if (lane === 'text') {
        input.text.tap(timeUs, event.y)
        return
      }
      if (lane === 'filter') {
        input.filter.tap(timeUs)
        return
      }
      if (input.cuts.tap(event.x, event.y)) return
      const hit = input.drawnClips
        .get()
        .find((clip) => timeUs >= clip.startUs && timeUs < clip.endUs)
      const playheadUs = input.playheadUs.get()
      if (
        hit &&
        hit.id !== input.selectedClipId &&
        !input.playing.get() &&
        (playheadUs < hit.startUs || playheadUs >= hit.endUs)
      )
        input.playheadUs.set(hit.startUs)
      scheduleOnRN(
        input.onSelect,
        hit && hit.id !== input.selectedClipId ? hit.id : null
      )
    },
  })
}
