import { Spacing } from '@trimo/theme'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { TrimoEngine } from 'trimo-engine'
import { Button, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { readable } from '@/shell/layout'
import { createStyles, useColors } from '@/theme/use-theme'
import { ArchiveProgress } from './archive-progress'
import { importProjectOnce, type ImportResult } from './import-project'

export function ImportScreen() {
  const styles = useStyles()
  const colors = useColors()
  const params = useLocalSearchParams<{ uri: string }>()
  const router = useRouter()
  const [result, setResult] = useState<ImportResult | null>(null)

  useEffect(() => {
    void importProjectOnce(params.uri).then((imported) => {
      if (imported._tag === 'Ok')
        return router.replace({
          pathname: '/editor/[id]',
          params: { id: imported.id },
        })
      if (imported._tag === 'Cancelled') return router.back()
      setResult(imported)
    })
  }, [params.uri, router])

  return (
    <SafeAreaView style={styles.sheet} edges={['bottom']}>
      <Stack.Screen options={{ gestureEnabled: result !== null }} />
      <Text style={styles.title}>{strings.projects.importProject}</Text>
      {result === null ? (
        <View style={styles.body}>
          <ArchiveProgress label={strings.projectFile.importing} />
          <Button
            variant='outline'
            onPress={() => void TrimoEngine.cancelArchive()}
          >
            <ButtonText>{strings.common.cancel}</ButtonText>
          </Button>
        </View>
      ) : (
        <View style={styles.body}>
          <View style={styles.failure}>
            <SymbolView
              name={{
                ios: 'exclamationmark.triangle.fill',
                android: 'error',
                web: 'error',
              }}
              size={40}
              tintColor={colors.destructive}
            />
            <Text style={styles.status}>
              {strings.projectFile.importFailed}
            </Text>
            <Text style={styles.message}>{failureMessage(result)}</Text>
          </View>
          <Button onPress={() => router.back()}>
            <ButtonText>{strings.common.close}</ButtonText>
          </Button>
        </View>
      )}
    </SafeAreaView>
  )
}

const failureMessage = (result: ImportResult) => {
  if (result._tag === 'NoSpace') return strings.projectFile.noSpace
  if (result._tag === 'NotAProject') return strings.projectFile.notAProject
  if (result._tag === 'Corrupt') return strings.projectFile.corrupt
  if (result._tag === 'FromNewerVersion')
    return strings.projectFile.fromNewerVersion
  if (result._tag === 'Failed') return strings.projectFile.importUnreadable
  return ''
}

const useStyles = createStyles((colors) => ({
  sheet: { ...readable, backgroundColor: colors.background },
  title: {
    color: colors.foreground,
    fontSize: 20,
    fontWeight: '700',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  failure: { alignItems: 'center', gap: Spacing.md },
  status: { color: colors.foreground, fontSize: 17, fontWeight: '600' },
  message: { color: colors.mutedForeground, fontSize: 14, textAlign: 'center' },
}))
