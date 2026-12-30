import { VOICE_FILTERS, setVoiceFilter, type VoiceFilter } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { FlatList, StyleSheet } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import {
  useTool,
  useSelectedClip,
  useSelectedAudioClip,
} from '../tools/tool-context'

const options = ['original', ...VOICE_FILTERS] as const

export function ClipVoicePanel() {
  const clip = useSelectedClip()
  return clip ? <VoicePanel scope='clip' clip={clip} /> : null
}

export function AudioVoicePanel() {
  const clip = useSelectedAudioClip()
  return clip ? <VoicePanel scope='audio' clip={clip} /> : null
}

function VoicePanel({
  scope,
  clip,
}: {
  scope: 'clip' | 'audio'
  clip: { id: string; voiceFilter?: VoiceFilter }
}) {
  const { edit } = useTool()
  return (
    <FlatList
      data={options}
      numColumns={2}
      columnWrapperStyle={styles.row}
      contentContainerStyle={styles.grid}
      keyExtractor={(key) => key}
      renderItem={({ item: key }) => {
        const filter = key === 'original' ? undefined : key
        const selected = clip.voiceFilter === filter
        const label = strings.audio.voiceFilter[key]
        return (
          <Button
            variant={selected ? 'default' : 'secondary'}
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            testID={'voice-filter-' + key}
            style={styles.choice}
            onPress={() =>
              edit((project) => setVoiceFilter(project, scope, clip.id, filter))
            }
          >
            <ButtonText>{label}</ButtonText>
          </Button>
        )
      }}
    />
  )
}
const styles = StyleSheet.create({
  row: { gap: Spacing.sm },
  grid: {
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  choice: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 48,
    paddingHorizontal: Spacing.xs,
  },
})
