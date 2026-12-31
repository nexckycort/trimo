import { Canvas, Picture } from '@shopify/react-native-skia'
import {
  layoutClips,
  pictureAssets,
  type Project,
  type TrimEdge,
  trimRangeUs,
} from '@trimo/core'
import { StyleSheet, View } from 'react-native'
import {
  GestureDetector,
  useCompetingGestures,
  useExclusiveGestures,
  usePanGesture,
} from 'react-native-gesture-handler'
import {
  cancelAnimation,
  useSharedValue,
  withDecay,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { AudioTrackMuteButtons } from '../audio/audio-track-mute-buttons'
import { MainTrackMuteButton } from '../audio/main-track-mute-button'
import { useAudioLane } from '../audio/use-audio-lane'
import { useMarkerSnap } from '../beats/use-marker-snap'
import { useFilterLane } from '../filters/use-filter-lane'
import { usePreviewFullscreen } from '../fullscreen/fullscreen-store'
import { useUnavailableAssets } from '../missing-media-store'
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
  hitTrimHandle,
  laneAt,
  pxToUs,
  type TrimGrab,
  usToPx,
} from './geometry'
import { LaneBadges } from './lane-badges'
import { timelineLayout } from './lane-rows'
import { TimelineViewport } from './timeline-viewport'
import { scrollEnd, useDrawnTrack } from './use-drawn-track'
import { useEdgeSnap } from './use-edge-snap'
import { useLaneScroll } from './use-lane-scroll'
import { useScrubSeek } from './use-scrub-seek'
import { useThumbnailDetail } from './use-thumbnail-detail'
import { isLaneDragging, useTimelineDrag } from './use-timeline-drag'
import { useTimelinePicture } from './use-timeline-picture'
import { useTimelineTap } from './use-timeline-tap'
import { type TimelineZoom, useZoomGesture } from './use-timeline-zoom'
import { useTrimGuide } from './use-trim-guide'

type TimelineProps = {
  project: Project
  playback: Playback
  zoom: TimelineZoom
  selectedClipId: string | null
  onSelect: (clipId: string | null) => void
  onTrim: (clipId: string, edge: TrimEdge, deltaUs: number) => void
  selectedAudioClipId: string | null
  onSelectAudio: (audioClipId: string | null) => void
  onMoveAudio: (audioClipId: string, startUs: number, track: number) => void
  onTrimAudio: (audioClipId: string, edge: TrimEdge, deltaUs: number) => void
}

export function Timeline({
  project,
  playback,
  zoom,
  selectedClipId,
  onSelect,
  onTrim,
  selectedAudioClipId,
  onSelectAudio,
  onMoveAudio,
  onTrimAudio,
}: TimelineProps) {
  const fullscreen = usePreviewFullscreen()
  const size = useSharedValue({ width: 0, height: 0 })
  const layout = timelineLayout({
    audioClips: project.audioClips,
    overlays: project.overlays,
    texts: project.texts,
  })
  const { scroll, viewport } = useLaneScroll(layout.height)
  const clips = layoutClips(project.clips)
  const durationUs = clips.at(-1)?.endUs ?? 0
  const scrollEndUs = scrollEnd(project)
  const track = useDrawnTrack()
  const drawnClips = track.clips
  const trimDeltaUs = track.trimDeltaUs
  const pxPerSecond = zoom.pxPerSecond
  const zooming = zoom.zooming
  const panStartUs = useSharedValue(0)
  const grabbedEdge = useSharedValue<TrimEdge | null>(null)
  const trimGrab = useSharedValue<TrimGrab>({
    clipId: '',
    index: -1,
    edge: 'end',
    baseUs: 0,
  })
  const trimViewUs = useSharedValue<number | null>(null)
  const trimAtLimit = useSharedValue(false)
  const playheadUs = playback.playheadUs
  const thumbnails = useThumbnails({
    assets: pictureAssets(project),
    clips,
    overlays: project.overlays,
    playheadUs,
  })
  const detail = useThumbnailDetail({
    clips,
    assets: project.assets,
    size,
    playheadUs,
    pxPerSecond,
    zooming,
  })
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
    layout,
    selectedId: selectedAudioClipId,
    size,
    playheadUs,
    pxPerSecond,
    onSelect: onSelectAudio,
    onMove: onMoveAudio,
    onTrim: onTrimAudio,
    snap: markerSnap.snap,
  })
  const laneInput = {
    layout,
    size,
    playheadUs,
    pxPerSecond,
    markersUs: markerSnap.markersUs,
  }
  const text = useTextLane(laneInput)
  const overlay = useOverlayLane(laneInput)
  const filter = useFilterLane(laneInput)
  const draggingLane = useSharedValue(false)
  const lanes = [overlay, audio, text, filter]
  const reorder = useClipReorder({
    layout,
    drawnClips,
    size,
    pxPerSecond,
    durationUs,
    playback,
  })
  const reversing = useReverseProgress()
  const cuts = useTransitionCuts({
    layout,
    drawnClips,
    size,
    playheadUs,
    pxPerSecond,
    selectedClipIndex: selectedIndex,
  })

  useScrubSeek(playback)

  const drag = useTimelineDrag({
    lanes,
    size,
    pxPerSecond,
    playheadUs,
    durationUs: scrollEndUs,
    panStartUs,
    selected,
    trimRanges,
    trimGrab,
    trimViewUs,
    trimDeltaUs,
    trimAtLimit,
    edgeSnap,
    trimGuide,
    markerSnap: markerSnap.snap,
  })

  const pan = usePanGesture({
    maxPointers: 1,
    onBegin: (event) => {
      scroll.begin(event.absoluteX, event.absoluteY)
      if (!playback.playing.get()) cancelAnimation(playheadUs)
      const grabbed = lanes.map((lane) => lane.grab(event.x, event.y))
      if (
        grabbed.includes(true) ||
        !selected ||
        laneAt(event.y, layout) !== 'track'
      ) {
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
    onActivate: (event) => {
      if (
        !audio.isDragging() &&
        scroll.activate(event.absoluteX, event.absoluteY)
      )
        return
      if (playback.playing.get()) scheduleOnRN(playback.pause)
      if (lanes.some(isLaneDragging)) {
        draggingLane.set(true)
        drag.holdEdge(
          event.x,
          audio.isDragging() ? Number.MAX_SAFE_INTEGER : scrollEndUs
        )
        return
      }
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
        drag.holdEdge(event.x, scrollEndUs)
        return
      }
      panStartUs.set(playheadUs.get())
      edgeSnap.begin(playheadUs.get())
    },
    onUpdate: (event) => {
      if (scroll.update(event.absoluteY)) return
      audio.aim(event.y)
      drag.update(event.x, event.translationX)
    },
    onDeactivate: (event) => {
      if (scroll.end(event.velocityY)) return
      drag.settle()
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
              velocity: -event.velocityX,
              velocityFactor: pxToUs(1, pxPerSecond.get()),
              clamp: [0, scrollEndUs],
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
    onFinalize: () => {
      draggingLane.set(false)
      drag.release()
    },
  })

  const pinch = useZoomGesture(zoom, size, scrollEndUs)

  const tap = useTimelineTap({
    layout,
    size,
    playheadUs,
    playing: playback.playing,
    pxPerSecond,
    drawnClips,
    selected,
    selectedClipId,
    overlay,
    audio,
    text,
    filter,
    cuts,
    onSelect,
  })

  const gesture = useCompetingGestures(
    pinch,
    reorder.gesture,
    useExclusiveGestures(pan, tap)
  )

  const picture = useTimelinePicture({
    draggingLane,
    layout,
    size,
    playheadUs,
    pxPerSecond,
    zooming,
    fps: project.canvas.fps,
    track: track.info,
    trimViewUs,
    trimGrab,
    trimDeltaUs,
    drawnClips,
    thumbnails,
    detail,
    unavailable: useUnavailableAssets(project.assets),
    reorder: reorder.reorder,
    reversing,
    overlay,
    audio,
    text,
    filter,
    markersUs: markerSnap.markersUs,
  })

  return (
    <TimelineViewport height={layout.height} viewport={viewport}>
      <GestureDetector gesture={gesture}>
        <View style={styles.fill}>
          {/* iOS drops a hidden canvas's native view, and the one it creates later comes back blank. */}
          {fullscreen ? null : (
            <Canvas style={styles.fill} opaque onSize={size}>
              <Picture picture={picture} />
            </Canvas>
          )}
        </View>
      </GestureDetector>
      <MainTrackMuteButton />
      <AudioTrackMuteButtons audioTop={layout.audioTop} />
      <LaneBadges layout={layout} />
    </TimelineViewport>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
})
