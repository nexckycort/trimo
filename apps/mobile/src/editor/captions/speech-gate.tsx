import { Text } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { downloadSpeechLocale, useCaptions } from './captions-store'
import { DOWNLOAD } from './symbols'

export function SpeechGate({ children }: { children: React.ReactNode }) {
  const styles = useStyles()
  const available = useCaptions((state) => state.available)
  const locale = useCaptions((state) =>
    state.options.find((option) => option.tag === state.locale)
  )
  if (!available)
    return (
      <Text style={styles.note} maxFontSizeMultiplier={1.5}>
        {strings.captions.unavailable}
      </Text>
    )
  if (locale && !locale.installed)
    return (
      <Button
        variant='secondary'
        onPress={() => void downloadSpeechLocale(locale.tag)}
      >
        <ButtonIcon name={DOWNLOAD} />
        <ButtonText>{strings.captions.getLanguage}</ButtonText>
      </Button>
    )
  return children
}

const useStyles = createStyles((colors) => ({
  note: { color: colors.mutedForeground, fontSize: 13 },
}))
