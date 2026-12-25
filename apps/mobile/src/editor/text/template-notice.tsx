import type { DecodedTextTemplateLibrary } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { startOver } from './text-templates-store'

export function TemplateNotice({
  message,
  children,
}: {
  message: string
  children?: ReactNode
}) {
  const styles = useStyles()
  return (
    <View style={styles.notice}>
      <Text style={styles.message}>{message}</Text>
      {children}
    </View>
  )
}

export function TemplatesUnavailable({
  reason,
}: {
  reason: Exclude<DecodedTextTemplateLibrary['_tag'], 'Ok'>
}) {
  if (reason === 'FromNewerVersion')
    return <TemplateNotice message={strings.textTemplates.newerVersion} />
  return (
    <TemplateNotice message={strings.textTemplates.corrupt}>
      <Button
        variant='outline'
        size='sm'
        testID='text-template-start-over'
        onPress={startOver}
      >
        <ButtonText>{strings.textTemplates.startOver}</ButtonText>
      </Button>
    </TemplateNotice>
  )
}

const useStyles = createStyles((colors) => ({
  notice: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  message: {
    color: colors.mutedForeground,
    fontSize: 13,
    textAlign: 'center',
  },
}))
