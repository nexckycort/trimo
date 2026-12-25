import type { Picks, Template } from '@trimo/core'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { strings } from '@/i18n/strings'
import { loadPicks, loadTemplate } from '@/lib/template-storage'
import { FillTemplateScreen } from '@/templates/fill-template-screen'
import { createStyles, useColors } from '@/theme/use-theme'

export default function TemplateRoute() {
  const styles = useStyles()
  const colors = useColors()
  const params = useLocalSearchParams<{ id: string }>()
  const [opened, setOpened] = useState<
    | { status: 'Loading' | 'Missing' | 'Corrupt' | 'FromNewerVersion' }
    | { status: 'Ok'; template: Template; picks: Picks }
  >({ status: 'Loading' })

  useEffect(() => {
    void Promise.all([loadTemplate(params.id), loadPicks(params.id)]).then(
      ([result, picks]) =>
        setOpened(
          result._tag === 'Ok'
            ? { status: 'Ok', template: result.template, picks }
            : { status: result._tag }
        )
    )
  }, [params.id])

  if (opened.status === 'Ok')
    return (
      <FillTemplateScreen template={opened.template} saved={opened.picks} />
    )
  return (
    <View style={styles.center}>
      {opened.status === 'Loading' ? (
        <ActivityIndicator color={colors.foreground} />
      ) : (
        <Text style={styles.message}>{MESSAGES[opened.status]}</Text>
      )}
    </View>
  )
}

const MESSAGES = {
  Missing: strings.templates.missing,
  Corrupt: strings.templates.corrupt,
  FromNewerVersion: strings.templates.fromNewerVersion,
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
