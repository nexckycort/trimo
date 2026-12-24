import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { reportError } from '@/lib/nexo'
import { createStyles } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'
import { importFont } from './my-fonts-store'

export function ImportFontButton({
  onImported,
}: {
  onImported: (font: string) => void
}) {
  const styles = useStyles()
  const { pause } = useTool()

  const pick = async () => {
    await pause()
    const result = await importFont().catch((error: unknown) => {
      reportError(error, { area: 'font-import' })
      return { _tag: 'Invalid' as const }
    })
    if (!result) return
    if (result._tag === 'Invalid') {
      toast(strings.fonts.invalid)
      return
    }
    toast(
      result._tag === 'Duplicate'
        ? strings.fonts.duplicate(result.font.name)
        : strings.fonts.imported(result.font.name)
    )
    if (result._tag === 'New') onImported(result.font.id)
  }

  return (
    <View style={styles.body}>
      <Button
        variant='secondary'
        size='sm'
        testID='font-import'
        onPress={() => void pick()}
      >
        <ButtonIcon name={IMPORT} />
        <ButtonText>{strings.fonts.import}</ButtonText>
      </Button>
      <Text style={styles.hint}>{strings.fonts.importHint}</Text>
    </View>
  )
}

const IMPORT = { ios: 'plus', android: 'add', web: 'add' } as const

const useStyles = createStyles((colors) => ({
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  hint: {
    flexShrink: 1,
    color: colors.mutedForeground,
    fontSize: 12,
  },
}))
