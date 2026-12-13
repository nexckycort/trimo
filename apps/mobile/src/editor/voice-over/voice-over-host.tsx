import { addAudioClip, setAudioClipVoice } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import {
  type AudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio'
import { randomUUID } from 'expo-crypto'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Text,
  View,
} from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { font, radius } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'
import { importRecording } from './import-recording'
import { closeVoiceOver, useVoiceOver } from './voice-over-store'

type Phase =
  | 'starting'
  | 'denied'
  | 'ready'
  | 'countdown'
  | 'recording'
  | 'saving'
  | 'failed'

const RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
}
const COUNTDOWN_SECONDS = 3
const METER_INTERVAL_MS = 50
const METER_FLOOR_DB = -60

export function VoiceOverHost() {
  const open = useVoiceOver((state) => state.open)
  if (!open) return null
  return <VoiceOverBar />
}

function VoiceOverBar() {
  const styles = useStyles()
  const tool = useTool()
  const recorder = useAudioRecorder(RECORDING_OPTIONS)
  const insets = useSafeAreaInsets()
  const [phase, setPhase] = useState<Phase>('starting')
  const [count, setCount] = useState(COUNTDOWN_SECONDS)
  const [muted, setMuted] = useState(false)
  const recording = useSharedValue(false)
  const startUs = useRef(0)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => {
    const prepare = async () => {
      const permission = await requestRecordingPermissionsAsync()
      if (!permission.granted) return 'denied' as const
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      })
      await recorder.prepareToRecordAsync()
      return 'ready' as const
    }
    void prepare().then(setPhase, () => setPhase('failed'))
    const pending = timers.current
    const preview = tool.previewRef
    return () => {
      pending.forEach(clearTimeout)
      void preview.current?.setMuted(false)
      void setAudioModeAsync({
        allowsRecording: false,
        interruptionMode: 'doNotMix',
      })
    }
  }, [recorder, tool.previewRef])

  const begin = async () => {
    await tool.play()
    recorder.record()
    startUs.current = tool.playheadUs.get()
    recording.set(true)
    setPhase('recording')
  }

  const countDown = () => {
    setCount(COUNTDOWN_SECONDS)
    setPhase('countdown')
    timers.current.push(
      ...Array.from({ length: COUNTDOWN_SECONDS }, (_, index) =>
        setTimeout(
          () => {
            if (index === COUNTDOWN_SECONDS - 1) void begin()
            else setCount(COUNTDOWN_SECONDS - 1 - index)
          },
          (index + 1) * 1000
        )
      )
    )
  }

  const stop = async () => {
    if (!recording.get()) return
    recording.set(false)
    setPhase('saving')
    await tool.pause()
    const saved = await recorder
      .stop()
      .then(() => (recorder.uri ? importRecording(recorder.uri) : null))
      .catch(() => null)
    if (!saved) {
      setPhase('failed')
      return
    }
    const clipId = randomUUID()
    const atUs = startUs.current
    tool.edit((current) =>
      setAudioClipVoice(
        addAudioClip(current, saved, clipId, atUs),
        clipId,
        true
      )
    )
    tool.select({ scope: 'audio', id: clipId })
    closeVoiceOver()
  }

  useAnimatedReaction(
    () => tool.playing.get(),
    (playing, previous) => {
      if (previous && !playing && recording.get()) scheduleOnRN(stop)
    }
  )

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (phase === 'recording') void stop()
        else if (phase !== 'saving') closeVoiceOver()
        return true
      }
    )
    return () => subscription.remove()
  })

  const toggleMute = (next: boolean) => {
    setMuted(next)
    void tool.previewRef.current?.setMuted(next)
  }

  return (
    <View
      style={[styles.bar, { paddingBottom: insets.bottom + Spacing.md }]}
      accessibilityViewIsModal
    >
      <View style={styles.header}>
        <Text style={styles.title}>
          {phase === 'recording'
            ? strings.voiceOver.recording
            : strings.voiceOver.title}
        </Text>
        {phase === 'recording' || phase === 'saving' ? null : (
          <Button
            variant='ghost'
            size='icon'
            accessibilityLabel={strings.common.close}
            onPress={closeVoiceOver}
          >
            <ButtonIcon name={CLOSE} />
          </Button>
        )}
      </View>
      <View style={styles.stage}>
        <PhaseContent
          phase={phase}
          count={count}
          recorder={recorder}
          onRecord={countDown}
          onStop={() => void stop()}
        />
      </View>
      {phase === 'ready' || phase === 'countdown' || phase === 'recording' ? (
        <View style={styles.footer}>
          <Text style={styles.footerLabel}>{strings.voiceOver.muteVideo}</Text>
          <Switch
            checked={muted}
            accessibilityLabel={strings.voiceOver.muteVideo}
            onCheckedChange={toggleMute}
          />
        </View>
      ) : null}
    </View>
  )
}

function PhaseContent({
  phase,
  count,
  recorder,
  onRecord,
  onStop,
}: {
  phase: Phase
  count: number
  recorder: AudioRecorder
  onRecord: () => void
  onStop: () => void
}) {
  const styles = useStyles()
  const colors = useColors()
  if (phase === 'denied')
    return (
      <View style={styles.message}>
        <Text style={styles.body}>{strings.voiceOver.denied}</Text>
        <Button variant='secondary' onPress={() => void Linking.openSettings()}>
          <ButtonText>{strings.voiceOver.openSettings}</ButtonText>
        </Button>
      </View>
    )
  if (phase === 'failed')
    return <Text style={styles.body}>{strings.voiceOver.failed}</Text>
  if (phase === 'countdown')
    return (
      <Text style={styles.count} accessibilityLiveRegion='assertive'>
        {count}
      </Text>
    )
  if (phase === 'ready')
    return (
      <Button variant='destructive' size='lg' onPress={onRecord}>
        <ButtonIcon name={MIC} />
        <ButtonText>{strings.voiceOver.record}</ButtonText>
      </Button>
    )
  if (phase === 'recording')
    return (
      <View style={styles.recording}>
        <LevelMeter recorder={recorder} />
        <Button variant='destructive' size='lg' onPress={onStop}>
          <ButtonIcon name={STOP} />
          <ButtonText>{strings.voiceOver.stop}</ButtonText>
        </Button>
      </View>
    )
  return <ActivityIndicator color={colors.foreground} />
}

function LevelMeter({ recorder }: { recorder: AudioRecorder }) {
  const styles = useStyles()
  const level = useSharedValue(0)

  useEffect(() => {
    const meter = setInterval(() => {
      const db = recorder.getStatus().metering ?? METER_FLOOR_DB
      level.set(Math.min(Math.max(1 - db / METER_FLOOR_DB, 0), 1))
    }, METER_INTERVAL_MS)
    return () => clearInterval(meter)
  }, [recorder, level])

  const fill = useAnimatedStyle(() => ({
    transform: [{ scaleX: level.get() }],
  }))
  return (
    <View
      style={styles.meter}
      accessible
      accessibilityLabel={strings.voiceOver.level}
    >
      <Animated.View style={[styles.meterFill, fill]} />
    </View>
  )
}

const CLOSE = { ios: 'xmark', android: 'close', web: 'close' } as const
const MIC = { ios: 'mic.fill', android: 'mic', web: 'mic' } as const
const STOP = { ios: 'stop.fill', android: 'stop', web: 'stop' } as const

const useStyles = createStyles((colors) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 240,
    gap: Spacing.md,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  title: { ...font.title, color: colors.foreground },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  message: { alignItems: 'center', gap: Spacing.md },
  body: { ...font.body, color: colors.mutedForeground, textAlign: 'center' },
  count: {
    fontSize: 56,
    fontWeight: '700',
    color: colors.foreground,
    fontVariant: ['tabular-nums'],
  },
  recording: { alignSelf: 'stretch', alignItems: 'center', gap: Spacing.lg },
  meter: {
    alignSelf: 'stretch',
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  meterFill: {
    height: 8,
    backgroundColor: colors.destructive,
    transformOrigin: 'left',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerLabel: { ...font.body, color: colors.foreground },
}))
