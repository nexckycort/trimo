import { useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Colors } from '@/constants/theme'
import { EditorScreen } from '@/editor/editor-screen'
import { useEditor } from '@/editor/editor-store'
import { loadProject } from '@/lib/project-storage'

export default function EditorRoute() {
  const params = useLocalSearchParams<{ id: string }>()
  const open = useEditor((state) => state.open)
  const [status, setStatus] = useState<
    'Loading' | 'Ok' | 'Missing' | 'Corrupt' | 'FromNewerVersion'
  >('Loading')

  useEffect(() => {
    void loadProject(params.id).then((result) => {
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
  Missing: 'This project no longer exists.',
  Corrupt: 'This project file is damaged and could not be opened.',
  FromNewerVersion:
    'This project was saved by a newer version of Trimo. Update the app to open it.',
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
