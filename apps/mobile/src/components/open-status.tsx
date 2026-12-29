import { ActivityIndicator, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'

export function OpenStatus({
  status,
  children,
  messages = MESSAGES,
}: {
  status: 'Loading' | keyof typeof MESSAGES
  children?: React.ReactNode
  messages?: typeof MESSAGES
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <View style={styles.center}>
      {status === 'Loading' ? (
        <ActivityIndicator color={colors.foreground} />
      ) : (
        <Text style={styles.message}>{messages[status]}</Text>
      )}
      {children}
    </View>
  )
}

const MESSAGES = {
  Missing: strings.editor.missing,
  Corrupt: strings.editor.corrupt,
  FromNewerVersion: strings.editor.fromNewerVersion,
}

const useStyles = createStyles((colors) => ({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  message: { color: colors.mutedForeground },
}))
