import {
  createProject,
  formatTimecode,
  insertClips,
  type Project,
  projectDurationUs,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors, Spacing } from '@/constants/theme'
import { pickMedia } from '@/lib/media-import'
import { listProjects, saveProject } from '@/lib/project-storage'

export function ProjectsScreen() {
  const router = useRouter()
  const [projects, setProjects] = useState<Project[]>([])

  useFocusEffect(
    useCallback(() => {
      void listProjects().then(setProjects)
    }, [])
  )

  const newProject = async () => {
    const assets = await pickMedia()
    if (assets.length === 0) return
    const now = Date.now()
    const project = insertClips(
      createProject({
        id: randomUUID(),
        name: new Date(now).toLocaleDateString(),
        now,
      }),
      assets.map((asset) => ({ clipId: randomUUID(), asset })),
      0
    )
    await saveProject(project)
    router.push({ pathname: '/editor/[id]', params: { id: project.id } })
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.heading}>Trimo</Text>
      <Pressable
        accessibilityRole='button'
        onPress={newProject}
        android_ripple={{ color: Colors.onPrimary }}
        style={styles.newButton}
      >
        <Text style={styles.newButtonText}>New project</Text>
      </Pressable>
      <FlatList
        data={projects}
        keyExtractor={(project) => project.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>Your projects will show up here.</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole='button'
            onPress={() =>
              router.push({ pathname: '/editor/[id]', params: { id: item.id } })
            }
            android_ripple={{ color: Colors.border }}
            style={styles.row}
          >
            <Text style={styles.rowTitle}>{item.name}</Text>
            <Text style={styles.rowMeta}>
              {`${item.clips.length} clips · ${formatTimecode(projectDurationUs(item))}`}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  heading: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: '700',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
  },
  newButton: {
    margin: Spacing.lg,
    paddingVertical: Spacing.lg,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: Colors.primary,
  },
  newButtonText: { color: Colors.onPrimary, fontSize: 16, fontWeight: '600' },
  list: { paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  empty: { color: Colors.textSecondary, textAlign: 'center', marginTop: 48 },
  row: {
    padding: Spacing.lg,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    gap: Spacing.xs,
  },
  rowTitle: { color: Colors.text, fontSize: 16, fontWeight: '600' },
  rowMeta: { color: Colors.textSecondary, fontSize: 13 },
})
