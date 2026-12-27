import {
  audioClipDurationUs,
  clipDurationUs,
  type Fades,
  MAX_FADE_US,
  setAudioClipFades,
  setClipFades,
  US_PER_SECOND,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { Label } from '@/components/ui/label'
import { Slider, SliderValue } from '@/components/ui/slider'
import { formatSeconds } from '@/components/ui/slider-math'
import { strings } from '@/i18n/strings'
import {
  useSelectedAudioClip,
  useSelectedClip,
  useTool,
} from '../tools/tool-context'

export function ClipFadePanel() {
  const clip = useSelectedClip()
  const { edit } = useTool()
  if (!clip) return null
  return (
    <FadeControl
      fades={clip}
      lengthUs={Math.min(clip.outUs - clip.inUs, clipDurationUs(clip))}
      onCommit={(fades) =>
        edit((current) => setClipFades(current, clip.id, fades))
      }
    />
  )
}

export function AudioFadePanel() {
  const audioClip = useSelectedAudioClip()
  const { edit } = useTool()
  if (!audioClip) return null
  return (
    <FadeControl
      fades={audioClip}
      lengthUs={audioClipDurationUs(audioClip)}
      onCommit={(fades) =>
        edit((current) => setAudioClipFades(current, audioClip.id, fades))
      }
    />
  )
}

function FadeControl({
  fades,
  lengthUs,
  onCommit,
}: {
  fades: Fades
  lengthUs: number
  onCommit: (fades: Fades) => void
}) {
  const maxSeconds = Math.min(MAX_FADE_US, lengthUs) / US_PER_SECOND
  return (
    <View style={styles.body}>
      <FadeRow
        label={strings.audio.fadeIn}
        seconds={fades.fadeInUs / US_PER_SECOND}
        maxSeconds={maxSeconds}
        onCommit={(seconds) =>
          onCommit({
            fadeInUs: seconds * US_PER_SECOND,
            fadeOutUs: fades.fadeOutUs,
          })
        }
      />
      <FadeRow
        label={strings.audio.fadeOut}
        seconds={fades.fadeOutUs / US_PER_SECOND}
        maxSeconds={maxSeconds}
        onCommit={(seconds) =>
          onCommit({
            fadeInUs: fades.fadeInUs,
            fadeOutUs: seconds * US_PER_SECOND,
          })
        }
      />
    </View>
  )
}

function FadeRow({
  label,
  seconds,
  maxSeconds,
  onCommit,
}: {
  label: string
  seconds: number
  maxSeconds: number
  onCommit: (seconds: number) => void
}) {
  const live = useSharedValue(seconds)

  useEffect(() => {
    live.set(seconds)
  }, [live, seconds])

  return (
    <View style={styles.row}>
      <View style={styles.label}>
        <Label>{label}</Label>
      </View>
      <Slider
        value={seconds}
        min={0}
        max={maxSeconds}
        step={0.1}
        liveValue={live}
        accessibilityLabel={label}
        accessibilityValueText={formatSeconds(seconds)}
        onValueCommit={onCommit}
      />
      <SliderValue value={live} format={formatSeconds} />
    </View>
  )
}

const styles = StyleSheet.create({
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { width: 64 },
})
