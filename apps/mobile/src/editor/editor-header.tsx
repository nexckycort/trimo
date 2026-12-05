import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { stopEditing } from '@/lib/session-storage'
import { createStyles } from '@/theme/use-theme'
import { useEditor } from './editor-store'
import { useTool } from './tools/tool-context'

export function EditorHeader({ durationUs }: { durationUs: number }) {
  const styles = useStyles()
  const { back, push } = useRouter()
  const { playing, pause } = useTool()
  const name = useEditor((state) => state.history.present.name)

  const openExport = async () => {
    if (playing.get()) await pause()
    push('/editor/export')
  }

  return (
    <View style={styles.header}>
      <Button
        variant='ghost'
        size='icon'
        accessibilityLabel={strings.common.close}
        onPress={() => {
          stopEditing()
          back()
        }}
      >
        <ButtonIcon name={CLOSE} />
      </Button>
      <Text style={styles.title} numberOfLines={1} accessibilityRole='header'>
        {name}
      </Text>
      <Button
        variant='ghost'
        size='icon'
        accessibilityLabel={strings.editor.export}
        disabled={durationUs === 0}
        onPress={openExport}
      >
        <ButtonIcon name={EXPORT} />
      </Button>
    </View>
  )
}

const CLOSE = { ios: 'xmark', android: 'close', web: 'close' } as const

const EXPORT = {
  ios: 'square.and.arrow.up',
  android: 'ios_share',
  web: 'ios_share',
} as const

const useStyles = createStyles((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    gap: Spacing.sm,
  },
  title: {
    flex: 1,
    textAlign: 'center',
    color: colors.foreground,
    fontSize: 15,
    fontWeight: '600',
  },
}))
