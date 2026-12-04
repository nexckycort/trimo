import { Canvas, Picture } from '@shopify/react-native-skia'
import {
  layoutClips,
  mediaAssets,
  type Project,
  type TrimEdge,
  trimRangeUs,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  GestureDetector,
  useCompetingGestures,
  useExclusiveGestures,
  usePanGesture,
  usePinchGesture,
  useTapGesture,
} from 'react-native-gesture-handler'
import {
  cancelAnimation,
  useAnimatedReaction,
  useSharedValue,
  withDecay,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { MainTrackMuteButton } from '../audio/main-track-mute-button'
import { useAudioLane } from '../audio/use-audio-lane'
import { useMarkerSnap } from '../beats/use-marker-snap'
import { useFilterLane } from '../filters/use-filter-lane'
import { useOverlayLane } from '../overlay/use-overlay-lane'
import { useTextLane } from '../text/use-text-lane'
import { useReverseProgress } from '../timing/reverse-store'
import { useClipReorder } from '../timing/use-clip-reorder'
import { useTransitionCuts } from '../transitions/use-transition-cuts'
import type { Playback } from '../use-playback'
import { useThumbnails } from '../use-thumbnails'
import {
  CLIP_GAP,
  clamp,
  DEFAULT_PX_PER_SECOND,
  hitTrimHandle,
  laneAt,
  MAX_PX_PER_SECOND,
  MIN_PX_PER_SECOND,
  pxToUs,
  type TrimGrab,
  usToPx,
} from './geometry'
import { clipKeyframeNear } from './keyframes'
import { useEdgeSnap } from './use-edge-snap'
import { useTimelinePicture } from './use-timeline-picture'
import { useTrimGuide } from './use-trim-guide'

const KEYFRAME_HIT_PX = 14

const tick = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
}

// React Compiler hoists capture-free arrows out of worklets into plain JS functions.
const isLaneDragging = (lane: { isDragging: () => boolean }) => {
  'worklet'
  return lane.isDragging()
}

type TimelineProps = {
  project: Project
  playback: Playback
  selectedClipId: string | null
  onSelect: (clipId: string | null) => void
  onTrim: (clipId: string, edge: TrimEdge, deltaUs: number) => void
  selectedAudioClipId: string | null
  onSelectAudio: (audioClipId: string | null) => void
  onMoveAudio: (audioClipId: string, startUs: number) => void
  onTrimAudio: (audioClipId: string, edge: TrimEdge, deltaUs: number) => void
}

export function Timeline({
  project,
  playback,
  selectedClipId,
  onSelect,
  onTrim,
  selectedAudioClipId,
  onSelectAudio,
  onMoveAudio,
  onTrimAudio,
}: TimelineProps) {
  const size = useSharedValue({ width: 0, height: 0 })
  const clips = layoutClips(project.clips)
  const durationUs = clips.at(-1)?.endUs ?? 0
  const drawnClips = useSharedValue(clips)
  const thumbnails = useThumbnails(mediaAssets(project))
  const pxPerSecond = useSharedValue(DEFAULT_PX_PER_SECOND)
  const panStartUs = useSharedValue(0)
  const pinchStart = useSharedValue(DEFAULT_PX_PER_SECOND)
  const grabbedEdge = useSharedValue<TrimEdge | null>(null)
  const trimGrab = useSharedValue<TrimGrab>({
    clipId: '',
    index: -1,
    edge: 'end',
    baseUs: 0,
  })
  const trimDeltaUs = useSharedValue(0)
  const trimViewUs = useSharedValue<number | null>(null)
  const trimAtLimit = useSharedValue(false)
  const playheadUs = playback.playheadUs
  const selectedIndex = clips.findIndex((clip) => clip.id === selectedClipId)
  const selected = clips[selectedIndex]
  const trimRanges = selected && {
    start: trimRangeUs(selected, project.assets[selected.assetId], 'start'),
    end: trimRangeUs(selected, project.assets[selected.assetId], 'end'),
  }

  const markerSnap = useMarkerSnap(project.markers, pxPerSecond)
  const trimGuide = useTrimGuide(pxPerSecond)
  const edgeSnap = useEdgeSnap(drawnClips, pxPerSecond)
  const audio = useAudioLane({
    project,
    selectedId: selectedAudioClipId,
    size,
    playheadUs,
    pxPerSecond,
    onSelect: onSelectAudio,
    onMove: onMoveAudio,
    onTrim: onTrimAudio,
    snap: markerSnap.snap,
  })
  const text = useTextLane({
    size,
    playheadUs,
    pxPerSecond,
    markersUs: markerSnap.markersUs,
  })
  const overlay = useOverlayLane({
    size,
    playheadUs,
    pxPerSecond,
    snap: markerSnap.snap,
  })
  const filter = useFilterLane({
    size,
    playheadUs,
    pxPerSecond,
    markersUs: markerSnap.markersUs,
  })
  const lanes = [overlay, audio, text, filter]
  const reorder = useClipReorder({
    drawnClips,
    size,
    pxPerSecond,
    durationUs,
    playback,
  })
  const reversing = useReverseProgress()
  const cuts = useTransitionCuts({
    drawnClips,
    size,
    playheadUs,
    pxPerSecond,
    selectedClipIndex: selectedIndex,
  })

  useEffect(() => {
    drawnClips.set(clips)
    trimDeltaUs.set(0)
  }, [clips, drawnClips, trimDeltaUs])

  useAnimatedReaction(
    () => playheadUs.get(),
    (timeUs, previous) => {
      if (playback.playing.get() || timeUs === previous) return
      scheduleOnRN(playback.seek, Math.round(timeUs))
    }
  )

  const pan = usePanGesture({
    maxPointers: 1,
    onBegin: (event) => {
      if (!playback.playing.get()) cancelAnimation(playheadUs)
      const grabbed = lanes.map((lane) => lane.grab(event.x, event.y))
      if (grabbed.includes(true) || !selected || laneAt(event.y) !== 'track') {
        grabbedEdge.set(null)
        return
      }
      const originX =
        size.get().width / 2 - usToPx(playheadUs.get(), pxPerSecond.get())
      grabbedEdge.set(
        hitTrimHandle(
          event.x,
          originX + usToPx(selected.startUs, pxPerSecond.get()),
          originX + usToPx(selected.endUs, pxPerSecond.get()) - CLIP_GAP
        )
      )
    },
    onActivate: () => {
      if (playback.playing.get()) scheduleOnRN(playback.pause)
      if (lanes.some(isLaneDragging)) return
      cancelAnimation(playheadUs)
      scheduleOnRN(playback.setScrubbing, true)
      const edge = grabbedEdge.get()
      if (edge && selected) {
        trimGrab.set({
          clipId: selected.id,
          index: selectedIndex,
          edge,
          baseUs: edge === 'start' ? selected.inUs : selected.outUs,
        })
        trimDeltaUs.set(0)
        trimAtLimit.set(false)
        trimViewUs.set(playheadUs.get())
        trimGuide.begin()
        return
      }
      panStartUs.set(playheadUs.get())
      edgeSnap.begin(playheadUs.get())
    },
    onUpdate: (event) => {
      const dragging = lanes.find(isLaneDragging)
      if (dragging) {
        dragging.update(event.translationX)
        return
      }
      const viewUs = trimViewUs.get()
      if (viewUs === null || !selected || !trimRanges) {
        playheadUs.set(
          edgeSnap.snap(
            clamp(
              panStartUs.get() - pxToUs(event.translationX, pxPerSecond.get()),
              0,
              durationUs
            )
          )
        )
        return
      }
      const edge = trimGrab.get().edge
      const range = trimRanges[edge]
      const rawUs = trimGuide.snap(
        markerSnap.snap(
          Math.round(pxToUs(event.translationX, pxPerSecond.get())),
          edge,
          selected.startUs,
          selected.endUs
        ),
        viewUs - (edge === 'start' ? selected.startUs : selected.endUs)
      )
      const deltaUs = clamp(rawUs, range.minUs, range.maxUs)
      const atLimit = deltaUs !== rawUs
      if (atLimit && !trimAtLimit.get()) scheduleOnRN(tick)
      trimAtLimit.set(atLimit)
      trimDeltaUs.set(deltaUs)
      playheadUs.set(
        edge === 'start'
          ? selected.startUs + Math.max(0, deltaUs)
          : selected.endUs + Math.min(0, deltaUs) - 1
      )
    },
    onDeactivate: (event) => {
      const dragging = lanes.find(isLaneDragging)
      if (dragging) {
        dragging.release()
        return
      }
      const viewUs = trimViewUs.get()
      if (viewUs === null) {
        playheadUs.set(
          withDecay(
            {
              velocity: -pxToUs(event.velocityX, pxPerSecond.get()),
              clamp: [0, durationUs],
            },
            () => scheduleOnRN(playback.setScrubbing, false)
          )
        )
        return
      }
      const grab = trimGrab.get()
      const deltaUs = trimDeltaUs.get()
      trimViewUs.set(null)
      playheadUs.set(
        clamp(
          viewUs,
          0,
          durationUs + (grab.edge === 'start' ? -deltaUs : deltaUs)
        )
      )
      scheduleOnRN(playback.setScrubbing, false)
      if (deltaUs !== 0) scheduleOnRN(onTrim, grab.clipId, grab.edge, deltaUs)
    },
  })

  const pinch = usePinchGesture({
    onActivate: () => {
      pinchStart.set(pxPerSecond.get())
    },
    onUpdate: (event) => {
      pxPerSecond.set(
        clamp(
          pinchStart.get() * event.scale,
          MIN_PX_PER_SECOND,
          MAX_PX_PER_SECOND
        )
      )
    },
  })

  const tap = useTapGesture({
    onDeactivate: (event) => {
      const timeUs =
        playheadUs.get() +
        pxToUs(event.x - size.get().width / 2, pxPerSecond.get())
      const lane = laneAt(event.y)
      const keyframeLane =
        lane === 'overlay' ? overlay : lane === 'text' ? text : null
      const toleranceUs = pxToUs(KEYFRAME_HIT_PX, pxPerSecond.get())
      const keyUs = keyframeLane
        ? keyframeLane.keyframeNear(timeUs, toleranceUs)
        : lane === 'track' && selected
          ? clipKeyframeNear(selected, timeUs, toleranceUs)
          : null
      if (keyUs !== null && !playback.playing.get()) {
        playheadUs.set(keyUs)
        return
      }
      if (lane === 'overlay') {
        overlay.tap(timeUs)
        return
      }
      if (lane === 'audio') {
        audio.tap(timeUs)
        return
      }
      if (lane === 'text') {
        text.tap(timeUs, event.y)
        return
      }
      if (lane === 'filter') {
        filter.tap(timeUs)
        return
      }
      if (cuts.tap(event.x, event.y)) return
      const hit = clips.find(
        (clip) => timeUs >= clip.startUs && timeUs < clip.endUs
      )
      scheduleOnRN(onSelect, hit && hit.id !== selectedClipId ? hit.id : null)
    },
  })

  const gesture = useCompetingGestures(
    pinch,
    reorder.gesture,
    useExclusiveGestures(pan, tap)
  )

  const picture = useTimelinePicture({
    size,
    playheadUs,
    pxPerSecond,
    trimViewUs,
    trimGrab,
    trimDeltaUs,
    drawnClips,
    thumbnails,
    selectedIndex,
    selectedCutIndex: cuts.selectedIndex,
    reorder: reorder.reorder,
    reversing,
    overlay,
    audio,
    text,
    filter,
    markersUs: markerSnap.markersUs,
  })

  return (
    <View style={{ height: text.height }}>
      <GestureDetector gesture={gesture}>
        <View style={styles.fill}>
          <Canvas style={styles.fill} opaque onSize={size}>
            <Picture picture={picture} />
          </Canvas>
        </View>
      </GestureDetector>
      <MainTrackMuteButton />
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
})
