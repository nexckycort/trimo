import { matchFont, PaintStyle, Skia } from '@shopify/react-native-skia'
import { media, type Palette } from '@trimo/theme'
import { useMemo } from 'react'
import { Platform } from 'react-native'
import { useColors } from '@/theme/use-theme'
import { makeTransitionPaints } from '../transitions/draw-transitions'
import { makeUnavailablePaints } from './draw-unavailable'

export type TimelinePaints = ReturnType<typeof makePaints>

export const useTimelinePaints = () => {
  const colors = useColors()
  return useMemo(() => makePaints(colors), [colors])
}

const makePaints = (colors: Palette) => {
  const clip = Skia.Paint()
  clip.setColor(Skia.Color(colors.clip))
  const selection = Skia.Paint()
  selection.setColor(Skia.Color(colors.selection))
  selection.setStyle(PaintStyle.Stroke)
  selection.setStrokeWidth(3)
  const handle = Skia.Paint()
  handle.setColor(Skia.Color(colors.selection))
  const grip = Skia.Paint()
  grip.setColor(Skia.Color(colors.background))
  const audio = Skia.Paint()
  audio.setColor(Skia.Color(colors.audioLane))
  const wave = Skia.Paint()
  wave.setColor(Skia.Color(colors.laneAccent))
  wave.setStyle(PaintStyle.Stroke)
  wave.setStrokeWidth(WAVE_BAR)
  wave.setAntiAlias(true)
  const laneEdge = Skia.Paint()
  laneEdge.setColor(Skia.Color(colors.background))
  laneEdge.setStyle(PaintStyle.Stroke)
  laneEdge.setStrokeWidth(1)
  const text = Skia.Paint()
  text.setColor(Skia.Color(colors.textLane))
  const overlay = Skia.Paint()
  overlay.setColor(Skia.Color(colors.overlayLane))
  const filter = Skia.Paint()
  filter.setColor(Skia.Color(colors.filterLane))
  const label = Skia.Paint()
  label.setColor(Skia.Color(colors.laneLabel))
  label.setAntiAlias(true)
  const durationShade = Skia.Paint()
  durationShade.setColor(Skia.Color(media.scrim))
  const durationLabel = Skia.Paint()
  durationLabel.setColor(Skia.Color(media.foreground))
  durationLabel.setAntiAlias(true)
  const ruler = Skia.Paint()
  ruler.setColor(Skia.Color(colors.mutedForeground))
  ruler.setAntiAlias(true)
  const playhead = Skia.Paint()
  playhead.setColor(Skia.Color(colors.playhead))
  const snapGuide = Skia.Paint()
  snapGuide.setColor(Skia.Color(colors.selection))
  const filterMark = Skia.Paint()
  filterMark.setColor(Skia.Color(colors.primary))
  const keyframe = Skia.Paint()
  keyframe.setColor(Skia.Color(colors.selection))
  const activeKeyframe = Skia.Paint()
  activeKeyframe.setColor(Skia.Color(colors.keyframe))
  const fade = Skia.Paint()
  fade.setColor(Skia.Color(colors.laneLabel))
  fade.setStyle(PaintStyle.Stroke)
  fade.setStrokeWidth(1.5)
  fade.setAntiAlias(true)
  const clipFade = Skia.Paint()
  clipFade.setColor(Skia.Color(media.foreground))
  clipFade.setStyle(PaintStyle.Stroke)
  clipFade.setStrokeWidth(1.5)
  clipFade.setAntiAlias(true)
  const marker = Skia.Paint()
  marker.setColor(Skia.Color(colors.tint))
  marker.setAntiAlias(true)
  const reverseShade = Skia.Paint()
  reverseShade.setColor(Skia.Color(colors.background))
  reverseShade.setAlphaf(0.6)
  const reverseBar = Skia.Paint()
  reverseBar.setColor(Skia.Color(colors.primary))
  const textAnimation = Skia.Paint()
  textAnimation.setColor(Skia.Color(colors.laneAccent))
  textAnimation.setStrokeWidth(TEXT_ANIMATION_BAR)
  const rect = Skia.XYWHRect(0, 0, 0, 0)
  const labelFont = matchFont({
    fontFamily: Platform.select({ ios: 'Helvetica', default: 'sans-serif' }),
    fontSize: LABEL_SIZE,
  })
  return {
    background: Skia.Color(colors.background),
    clip,
    selection,
    handle,
    grip,
    audio,
    wave,
    waveBuilder: Skia.PathBuilder.Make(),
    laneEdge,
    text,
    overlay,
    filter,
    label,
    durationShade,
    durationLabel,
    labelFont,
    ruler,
    rulerFont: matchFont({
      fontFamily: Platform.select({ ios: 'Helvetica', default: 'sans-serif' }),
      fontSize: RULER_SIZE,
    }),
    playhead,
    snapGuide,
    filterMark,
    keyframe,
    activeKeyframe,
    fade,
    clipFade,
    marker,
    reverseShade,
    reverseBar,
    textAnimation,
    transition: makeTransitionPaints(colors),
    unavailable: makeUnavailablePaints(colors, labelFont),
    image: Skia.Paint(),
    recorder: Skia.PictureRecorder(),
    bounds: Skia.XYWHRect(0, 0, 0, 0),
    frameRecorder: Skia.PictureRecorder(),
    frameBounds: Skia.XYWHRect(0, 0, 0, 0),
    rect,
    src: Skia.XYWHRect(0, 0, 0, 0),
    clipShape: { rect, rx: RADIUS, ry: RADIUS },
    handleShape: { rect, rx: HANDLE_RADIUS, ry: HANDLE_RADIUS },
    gripShape: { rect, rx: GRIP_WIDTH / 2, ry: GRIP_WIDTH / 2 },
    keyframeShape: Skia.XYWHRect(
      -KEYFRAME_SIZE / 2,
      -KEYFRAME_SIZE / 2,
      KEYFRAME_SIZE,
      KEYFRAME_SIZE
    ),
  }
}

export const RADIUS = 6
export const LABEL_SIZE = 11
const RULER_SIZE = 10
export const TEXT_ANIMATION_BAR = 3
export const GRIP_WIDTH = 3
const WAVE_BAR = 1.5
export const KEYFRAME_SIZE = 8
const HANDLE_RADIUS = 4
