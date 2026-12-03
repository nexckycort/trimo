import { Canvas, Picture, Skia } from '@shopify/react-native-skia'
import { layoutClips, type Project } from '@trimo/core'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import {
  cancelAnimation,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withDecay,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { Playback } from '../use-playback'
import { useThumbnails } from '../use-thumbnails'
import { drawTimeline, useTimelinePaints } from './draw-timeline'
import {
  clamp,
  DEFAULT_PX_PER_SECOND,
  MAX_PX_PER_SECOND,
  MIN_PX_PER_SECOND,
  pxToUs,
  TIMELINE_HEIGHT,
} from './geometry'

type TimelineProps = {
  project: Project
  playback: Playback
  selectedClipId: string | null
  onSelect: (clipId: string | null) => void
}

export function Timeline({
  project,
  playback,
  selectedClipId,
  onSelect,
}: TimelineProps) {
  const [width, setWidth] = useState(0)
  const clips = layoutClips(project.clips)
  const durationUs = clips.at(-1)?.endUs ?? 0
  const thumbnails = useThumbnails(project.assets)
  const pxPerSecond = useSharedValue(DEFAULT_PX_PER_SECOND)
  const panStartUs = useSharedValue(0)
  const pinchStart = useSharedValue(DEFAULT_PX_PER_SECOND)
  const playheadUs = playback.playheadUs

  useAnimatedReaction(
    () => playheadUs.value,
    (timeUs, previous) => {
      if (playback.playing.value || timeUs === previous) return
      scheduleOnRN(playback.seek, Math.round(timeUs))
    }
  )

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart(() => {
      if (playback.playing.value) scheduleOnRN(playback.pause)
      cancelAnimation(playheadUs)
      scheduleOnRN(playback.setScrubbing, true)
      panStartUs.value = playheadUs.value
    })
    .onUpdate((event) => {
      playheadUs.value = clamp(
        panStartUs.value - pxToUs(event.translationX, pxPerSecond.value),
        0,
        durationUs
      )
    })
    .onEnd((event) => {
      playheadUs.value = withDecay(
        {
          velocity: -pxToUs(event.velocityX, pxPerSecond.value),
          clamp: [0, durationUs],
        },
        () => scheduleOnRN(playback.setScrubbing, false)
      )
    })

  const pinch = Gesture.Pinch()
    .onStart(() => {
      pinchStart.value = pxPerSecond.value
    })
    .onUpdate((event) => {
      pxPerSecond.value = clamp(
        pinchStart.value * event.scale,
        MIN_PX_PER_SECOND,
        MAX_PX_PER_SECOND
      )
    })

  const tap = Gesture.Tap().onEnd((event) => {
    const timeUs =
      playheadUs.value + pxToUs(event.x - width / 2, pxPerSecond.value)
    const hit = clips.find(
      (clip) => timeUs >= clip.startUs && timeUs < clip.endUs
    )
    scheduleOnRN(onSelect, hit && hit.id !== selectedClipId ? hit.id : null)
  })

  const paints = useTimelinePaints()

  const picture = useDerivedValue(() => {
    const recorder = Skia.PictureRecorder()
    const canvas = recorder.beginRecording(
      Skia.XYWHRect(0, 0, width, TIMELINE_HEIGHT)
    )
    drawTimeline(canvas, {
      width,
      height: TIMELINE_HEIGHT,
      playheadUs: playheadUs.value,
      pxPerSecond: pxPerSecond.value,
      clips,
      thumbnails,
      selectedClipId,
      paints,
    })
    return recorder.finishRecordingAsPicture()
  }, [width, clips, thumbnails, selectedClipId, paints])

  return (
    <GestureDetector gesture={Gesture.Race(pinch, Gesture.Exclusive(pan, tap))}>
      <View
        style={styles.container}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        <Canvas style={styles.canvas}>
          <Picture picture={picture} />
        </Canvas>
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  container: { height: TIMELINE_HEIGHT },
  canvas: { flex: 1 },
})
