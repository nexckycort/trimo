import { moveClip, type PlacedClip } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import {
  GestureStateManager,
  usePanGesture,
} from 'react-native-gesture-handler'
import {
  cancelAnimation,
  type SharedValue,
  useAnimatedReaction,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useEditor } from '../editor-store'
import {
  clamp,
  laneAt,
  pxToUs,
  type TimelineLayout,
} from '../timeline/geometry'
import type { Playback } from '../use-playback'
import {
  type ClipReorder,
  clipIndexAt,
  IDLE_REORDER,
  liftedIndex,
  reorderTarget,
} from './timing-geometry'

const LIFT_DELAY_MS = 350
const EDGE_PX = 48
const MAX_SCROLL_PX_PER_FRAME = 14

const lift = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
}

const drop = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

const passNeighbour = () => {
  void Haptics.selectionAsync()
}

type ClipReorderInput = {
  layout: TimelineLayout
  drawnClips: SharedValue<PlacedClip[]>
  size: SharedValue<{ width: number; height: number }>
  pxPerSecond: SharedValue<number>
  durationUs: number
  playback: Playback
}

export const useClipReorder = ({
  layout,
  drawnClips,
  size,
  pxPerSecond,
  durationUs,
  playback,
}: ClipReorderInput) => {
  const playheadUs = playback.playheadUs
  const edit = useEditor((state) => state.edit)
  const reorder = useSharedValue<ClipReorder>(IDLE_REORDER)
  const fingerX = useSharedValue(0)
  const grabUs = useSharedValue(0)

  useAnimatedReaction(
    () => drawnClips.get(),
    (next) => {
      const current = reorder.get()
      if (current.index >= 0 && liftedIndex(current, next) < 0)
        reorder.set(IDLE_REORDER)
    }
  )

  const fingerUs = () => {
    'worklet'
    return (
      playheadUs.get() +
      pxToUs(fingerX.get() - size.get().width / 2, pxPerSecond.get())
    )
  }

  const follow = () => {
    'worklet'
    const current = reorder.get()
    if (current.index < 0) return
    const offsetUs = fingerUs() - grabUs.get()
    const toIndex = reorderTarget(drawnClips.get(), current.index, offsetUs)
    if (toIndex !== current.toIndex) scheduleOnRN(passNeighbour)
    reorder.set({ ...current, toIndex, offsetUs })
  }

  const autoScroll = useFrameCallback(() => {
    const x = fingerX.get()
    const width = size.get().width
    const push =
      x < EDGE_PX
        ? (x - EDGE_PX) / EDGE_PX
        : x > width - EDGE_PX
          ? (x - width + EDGE_PX) / EDGE_PX
          : 0
    if (push === 0) return
    playheadUs.set(
      clamp(
        playheadUs.get() +
          pxToUs(push * MAX_SCROLL_PX_PER_FRAME, pxPerSecond.get()),
        0,
        durationUs
      )
    )
    follow()
  }, false)

  const setAutoScroll = (active: boolean) => autoScroll.setActive(active)

  const commit = (clipId: string, toIndex: number) =>
    edit((current) => moveClip(current, clipId, toIndex))

  const gesture = usePanGesture({
    activateAfterLongPress: LIFT_DELAY_MS,
    maxPointers: 1,
    onBegin: (event) => {
      const timeUs =
        playheadUs.get() +
        pxToUs(event.x - size.get().width / 2, pxPerSecond.get())
      if (
        laneAt(event.y, layout) !== 'track' ||
        clipIndexAt(drawnClips.get(), timeUs) < 0
      )
        GestureStateManager.fail(event.handlerTag)
    },
    onActivate: (event) => {
      if (playback.playing.get()) scheduleOnRN(playback.pause)
      cancelAnimation(playheadUs)
      fingerX.set(event.x)
      const timeUs = fingerUs()
      const index = clipIndexAt(drawnClips.get(), timeUs)
      if (index < 0) return
      grabUs.set(timeUs)
      reorder.set({
        clipId: drawnClips.get()[index]!.id,
        index,
        toIndex: index,
        offsetUs: 0,
      })
      scheduleOnRN(lift)
      scheduleOnRN(setAutoScroll, true)
    },
    onUpdate: (event) => {
      fingerX.set(event.x)
      follow()
    },
    onDeactivate: () => {
      const current = reorder.get()
      const clip = drawnClips.get()[current.index]
      if (!clip) return
      scheduleOnRN(drop)
      if (current.toIndex === current.index) return
      scheduleOnRN(commit, clip.id, current.toIndex)
    },
    onFinalize: () => {
      scheduleOnRN(setAutoScroll, false)
      const current = reorder.get()
      if (current.toIndex === current.index) reorder.set(IDLE_REORDER)
    },
  })

  return { gesture, reorder }
}
