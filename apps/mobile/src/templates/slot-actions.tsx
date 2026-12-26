import { Spacing } from '@trimo/theme'
import { StyleSheet, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'

export type SlotPanel = 'trim' | 'volume'

export function SlotActions({
  panel,
  canTrim,
  onToggle,
  onReplace,
  onFrame,
}: {
  panel: SlotPanel | null
  canTrim: boolean
  onToggle: (panel: SlotPanel) => void
  onReplace: () => void
  onFrame: (() => void) | undefined
}) {
  return (
    <View style={styles.actions}>
      <Button
        variant='ghost'
        size='sm'
        style={styles.action}
        onPress={onReplace}
      >
        <ButtonIcon name={REPLACE} />
        <ButtonText>{strings.timing.replace}</ButtonText>
      </Button>
      {canTrim ? (
        <Button
          variant={panel === 'trim' ? 'secondary' : 'ghost'}
          size='sm'
          style={styles.action}
          accessibilityState={{ expanded: panel === 'trim' }}
          onPress={() => onToggle('trim')}
        >
          <ButtonIcon name={TRIM} />
          <ButtonText>{strings.templates.trim}</ButtonText>
        </Button>
      ) : null}
      {onFrame ? (
        <Button
          variant='ghost'
          size='sm'
          style={styles.action}
          onPress={onFrame}
        >
          <ButtonIcon name={FRAME} />
          <ButtonText>{strings.templates.frame}</ButtonText>
        </Button>
      ) : null}
      <Button
        variant={panel === 'volume' ? 'secondary' : 'ghost'}
        size='sm'
        style={styles.action}
        accessibilityState={{ expanded: panel === 'volume' }}
        onPress={() => onToggle('volume')}
      >
        <ButtonIcon name={VOLUME} />
        <ButtonText>{strings.audio.volume}</ButtonText>
      </Button>
    </View>
  )
}

const REPLACE = {
  ios: 'arrow.triangle.2.circlepath',
  android: 'swap_horiz',
  web: 'swap_horiz',
} as const
const TRIM = {
  ios: 'scissors',
  android: 'content_cut',
  web: 'content_cut',
} as const
const FRAME = { ios: 'crop', android: 'crop', web: 'crop' } as const
const VOLUME = {
  ios: 'speaker.wave.2',
  android: 'volume_up',
  web: 'volume_up',
} as const

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.sm,
  },
  action: {
    flex: 1,
    flexDirection: 'column',
    gap: Spacing.xs,
    minHeight: 52,
    paddingHorizontal: Spacing.xs,
  },
})
