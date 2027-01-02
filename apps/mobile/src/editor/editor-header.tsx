import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { ExportHeaderActions } from '@/export/export-header-actions'
import { strings } from '@/i18n/strings'
import { stopEditing } from '@/lib/session-storage'
import { createStyles } from '@/theme/use-theme'
import { useEditor } from './editor-store'

export function EditorHeader() {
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

const CLOSE = {
  ios: 'chevron.left',
  android: 'arrow_back_ios_new',
  web: 'arrow_back_ios_new',
} as const

const useStyles = createStyles((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: Spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.foreground,
    fontSize: 17,
    fontWeight: '600',
  },
}))
