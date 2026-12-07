import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { useEditor } from '@/editor/editor-store'
import { ExportHeaderActions } from '@/export/export-header-actions'
import { strings } from '@/i18n/strings'
import { stopEditing } from '@/lib/session-storage'
import { createStyles } from '@/theme/use-theme'

export function TemplateEditorHeader() {
  const styles = useStyles()
  const { back } = useRouter()
  const name = useEditor((state) => state.history.present.name)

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
      <ExportHeaderActions />
    </View>
  )
}

const CLOSE = { ios: 'xmark', android: 'close', web: 'close' } as const

const useStyles = createStyles((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.md,
    gap: Spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.foreground,
    fontSize: 15,
    fontWeight: '600',
  },
}))
