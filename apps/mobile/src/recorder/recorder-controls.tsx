import { ActivityIndicator, Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, ButtonIcon } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { useRecorder, useRecorderActions } from './recorder-context'

export function RecorderControls() {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const status = useRecorder((state) => state.status)
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + Spacing.lg }]}>
      <View style={styles.side}>
        {status === 'idle' ? <ScriptButton /> : <PauseButton />}
      </View>
      <RecordButton />
      <View style={styles.side}>
        {status === 'idle' ? <FlipButton /> : null}
      </View>
    </View>
  )
}

function ScriptButton() {
  const actions = useRecorderActions()
  return (
    <Button
      variant='secondary'
      size='icon'
      accessibilityLabel={strings.recorder.script}
      onPress={() => actions.setScriptOpen(true)}
    >
      <ButtonIcon
        name={{ ios: 'doc.text', android: 'description', web: 'description' }}
      />
    </Button>
  )
}

function FlipButton() {
  const actions = useRecorderActions()
  return (
    <Button
      variant='secondary'
      size='icon'
      accessibilityLabel={strings.recorder.flip}
      onPress={actions.flipCamera}
    >
      <ButtonIcon
        name={{
          ios: 'arrow.triangle.2.circlepath.camera',
          android: 'cameraswitch',
          web: 'cameraswitch',
        }}
      />
    </Button>
  )
}

function PauseButton() {
  const actions = useRecorderActions()
  const canPause = useRecorder((state) => state.canPause)
  const status = useRecorder((state) => state.status)
  if (!canPause || (status !== 'recording' && status !== 'paused')) return null
  return (
    <Button
      variant='secondary'
      size='icon'
      accessibilityLabel={
        status === 'paused' ? strings.recorder.resume : strings.recorder.pause
      }
      onPress={() => void actions.togglePause()}
    >
      <ButtonIcon
        name={
          status === 'paused'
            ? {
                ios: 'record.circle',
                android: 'fiber_manual_record',
                web: 'fiber_manual_record',
              }
            : { ios: 'pause.fill', android: 'pause', web: 'pause' }
        }
      />
    </Button>
  )
}

function RecordButton() {
  const styles = useStyles()
  const colors = useColors()
  const actions = useRecorderActions()
  const status = useRecorder((state) => state.status)
  const ready = useRecorder((state) => state.ready)
  if (status === 'saving')
    return (
      <View style={styles.ring}>
        <ActivityIndicator color={colors.foreground} />
      </View>
    )
  const recording = status === 'recording' || status === 'paused'
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={RECORD_LABELS[status]}
      accessibilityState={{ disabled: !ready }}
      disabled={!ready}
      onPress={actions.pressRecord}
      style={({ pressed }) => [styles.ring, pressed ? styles.pressed : null]}
    >
      <View style={recording ? styles.stop : styles.dot} />
    </Pressable>
  )
}

const RECORD_LABELS = {
  idle: strings.recorder.startRecording,
  countdown: strings.recorder.cancelCountdown,
  recording: strings.recorder.stopRecording,
  paused: strings.recorder.stopRecording,
}

const RING = 76

const useStyles = createStyles((colors) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.lg,
  },
  side: { width: RING, alignItems: 'center' },
  ring: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 4,
    borderColor: colors.foreground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  dot: {
    width: RING - 16,
    height: RING - 16,
    borderRadius: (RING - 16) / 2,
    backgroundColor: colors.destructive,
  },
  stop: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: colors.destructive,
  },
}))
