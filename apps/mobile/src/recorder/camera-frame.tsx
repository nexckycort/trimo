import { media } from '@trimo/theme'
import { CameraView } from 'expo-camera'
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { createStyles } from '@/theme/use-theme'
import {
  useRecorder,
  useRecorderActions,
  useRecorderCamera,
} from './recorder-context'

export function CameraFrame() {
  const styles = useStyles()
  const window = useWindowDimensions()
  const ratio = window.width > window.height ? 16 / 9 : 9 / 16
  const width = Math.min(window.width, window.height * ratio)
  return (
    <View style={styles.center}>
      <View style={{ width, height: width / ratio }}>
        <CameraPreview />
        <CameraGrid />
        <Countdown />
      </View>
    </View>
  )
}

function CameraPreview() {
  const camera = useRecorderCamera()
  const actions = useRecorderActions()
  const facing = useRecorder((state) => state.settings.facing)
  const quality = useRecorder((state) => state.settings.quality)
  const torch = useRecorder((state) => state.torch)
  const muted = useRecorder((state) => state.muted ?? true)
  return (
    <CameraView
      ref={camera}
      style={StyleSheet.absoluteFill}
      mode='video'
      ratio='16:9'
      facing={facing}
      videoQuality={quality}
      enableTorch={torch}
      mute={muted}
      onCameraReady={actions.onCameraReady}
      onMountError={actions.onMountError}
      onRecordingProgress={actions.onRecordingProgress}
    />
  )
}

function CameraGrid() {
  const styles = useStyles()
  const grid = useRecorder((state) => state.settings.grid)
  if (!grid) return null
  return (
    <View style={styles.grid}>
      <View style={[styles.vertical, styles.firstThird]} />
      <View style={[styles.vertical, styles.secondThird]} />
      <View style={[styles.horizontal, styles.firstRow]} />
      <View style={[styles.horizontal, styles.secondRow]} />
    </View>
  )
}

function Countdown() {
  const styles = useStyles()
  const countdown = useRecorder((state) =>
    state.status === 'countdown' ? state.countdown : 0
  )
  if (countdown === 0) return null
  return (
    <View style={styles.grid}>
      <Text style={styles.countdown}>{countdown}</Text>
    </View>
  )
}

const LINE = media.line

const useStyles = createStyles((colors) => ({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  vertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: LINE,
  },
  horizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: LINE,
  },
  firstThird: { left: '33.33%' },
  secondThird: { left: '66.66%' },
  firstRow: { top: '33.33%' },
  secondRow: { top: '66.66%' },
  countdown: {
    color: colors.foreground,
    fontSize: 96,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textShadowColor: media.textShadow,
    textShadowRadius: 12,
  },
}))
