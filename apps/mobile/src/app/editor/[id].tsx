import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Colors } from '@/constants/theme'
import { EditorScreen } from '@/editor/editor-screen'
import { useEditor } from '@/editor/editor-store'
import { strings } from '@/i18n/strings'
import { loadProject } from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'

export default function EditorRoute() {
  const params = useLocalSearchParams<{ id: string }>()
  const open = useEditor((state) => state.open)
  const [status, setStatus] = useState<
    'Loading' | 'Ok' | 'Missing' | 'Corrupt' | 'FromNewerVersion'
  >('Loading')

  useEffect(() => {
    void flushSave()
      .then(() => loadProject(params.id))
      .then((result) => {
        if (result._tag === 'Ok') open(result.project)
        setStatus(result._tag)
      })
  }, [params.id, open])

  if (status === 'Ok') return <EditorScreen />
  return (
    <View style={styles.center}>
      {status === 'Loading' ? (
        <ActivityIndicator color={Colors.text} />
      ) : (
        <Text style={styles.message}>{MESSAGES[status]}</Text>
      )}
    </View>
  )
}

const MESSAGES = {
  Missing: strings.editor.missing,
  Corrupt: strings.editor.corrupt,
  FromNewerVersion: strings.editor.fromNewerVersion,
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  message: { color: Colors.textSecondary },
})
