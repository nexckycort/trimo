import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { Text, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { ExportHeaderActions } from '@/export/export-header-actions'
import { strings } from '@/i18n/strings'
import { busyWhile } from '@/lib/busy'
import { stopEditing } from '@/lib/session-storage'
import { saveTemplateFrom } from '@/templates/templates-store'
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
      <Button
        variant='ghost'
        size='icon'
        accessibilityLabel={strings.templates.saveAsTemplate}
        onPress={saveAsTemplate}
      >
        <ButtonIcon name={TEMPLATE} />
      </Button>
      <ExportHeaderActions />
    </View>
  )
}

const saveAsTemplate = async () => {
  const template = await busyWhile(() =>
    saveTemplateFrom(useEditor.getState().history.present)
  )
  toast(strings.templates.saved(template.name))
}

const CLOSE = {
  ios: 'chevron.left',
  android: 'arrow_back_ios_new',
  web: 'arrow_back_ios_new',
} as const
const TEMPLATE = {
  ios: 'rectangle.stack.badge.plus',
  android: 'dashboard_customize',
  web: 'dashboard_customize',
} as const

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
    fontSize: 17,
    fontWeight: '600',
  },
}))
