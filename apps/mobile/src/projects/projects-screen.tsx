import {
  createProject,
  insertClips,
  type Project,
  projectDurationUs,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import {
  FlatList,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Colors, Spacing } from '@/constants/theme'
import { locale, strings } from '@/i18n/strings'
import { pickMedia } from '@/lib/media-import'
import {
  deleteProject,
  listProjects,
  renameProject,
  saveProject,
} from '@/lib/project-storage'
import { EmptyState } from './empty-state'
import { HomeHeader } from './home-header'
import { NewProjectButton } from './new-project-button'
import { ProjectCard } from './project-card'
import { confirmDelete, promptRename, showProjectMenu } from './project-menu'
import { createRelativeDate } from './relative-date'
import { RenameDialog } from './rename-dialog'

const GAP = Spacing.md

const relativeDate = createRelativeDate(strings.relativeDate, locale)

export function ProjectsScreen() {
  const { push } = useRouter()
  const insets = useSafeAreaInsets()
  const cardWidth = (useWindowDimensions().width - Spacing.lg * 2 - GAP) / 2
  const [projects, setProjects] = useState<Project[] | null>(null)
  const [loadedAt, setLoadedAt] = useState(0)
  const [renaming, setRenaming] = useState<{ id: string; name: string }>()

  useFocusEffect(
    useCallback(() => {
      void listProjects().then((loaded) => {
        setLoadedAt(Date.now())
        setProjects(loaded)
      })
    }, [])
  )

  const openProject = (id: string) =>
    push({ pathname: '/editor/[id]', params: { id } })

  const newProject = async () => {
    const assets = await pickMedia()
    if (assets.length === 0) return
    const now = Date.now()
    const project = insertClips(
      createProject({
        id: randomUUID(),
        name: new Date(now).toLocaleDateString(locale),
        now,
      }),
      assets.map((asset) => ({ clipId: randomUUID(), asset })),
      0
    )
    await saveProject(project)
    openProject(project.id)
  }

  const rename = (id: string, name: string) => {
    setRenaming(undefined)
    setProjects((current) =>
      (current ?? []).map((project) =>
        project.id === id ? { ...project, name } : project
      )
    )
    void renameProject(id, name)
  }

  const remove = (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    setProjects((current) =>
      (current ?? []).filter((project) => project.id !== id)
    )
    void deleteProject(id)
  }

  const showMenu = (id: string, name: string) =>
    showProjectMenu(
      name,
      () =>
        Platform.OS === 'ios'
          ? promptRename(name, (next) => rename(id, next))
          : setRenaming({ id, name }),
      () => confirmDelete(() => remove(id))
    )

  if (!projects) return <View style={styles.screen} />

  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      {projects.length === 0 ? (
        <>
          <View style={styles.emptyHeader}>
            <HomeHeader />
          </View>
          <EmptyState onCreate={newProject} />
        </>
      ) : (
        <>
          <FlatList
            data={projects}
            numColumns={2}
            keyExtractor={projectKey}
            ListHeaderComponent={<HomeHeader />}
            columnWrapperStyle={styles.row}
            contentContainerStyle={[
              styles.list,
              { paddingBottom: insets.bottom + FAB_CLEARANCE },
            ]}
            renderItem={({ item }) => {
              const clip = item.clips[0]
              return (
                <ProjectCard
                  id={item.id}
                  name={item.name}
                  clipCount={item.clips.length}
                  durationUs={projectDurationUs(item)}
                  updated={relativeDate(item.updatedAt, loadedAt)}
                  coverUri={clip ? item.assets[clip.assetId]?.uri : undefined}
                  coverTimeUs={clip?.inUs ?? 0}
                  width={cardWidth}
                  onOpen={openProject}
                  onMenu={showMenu}
                />
              )
            }}
          />
          <View style={[styles.fab, { bottom: insets.bottom + Spacing.lg }]}>
            <NewProjectButton onPress={newProject} />
          </View>
        </>
      )}
      {renaming ? (
        <RenameDialog
          name={renaming.name}
          onCancel={() => setRenaming(undefined)}
          onRename={(name) => rename(renaming.id, name)}
        />
      ) : null}
    </SafeAreaView>
  )
}

const projectKey = (project: Project) => project.id

const EDGES = ['top', 'left', 'right'] as const

const FAB_CLEARANCE = 96

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  emptyHeader: { paddingHorizontal: Spacing.lg },
  list: { paddingHorizontal: Spacing.lg, gap: Spacing.xl },
  row: { gap: GAP },
  fab: { position: 'absolute', right: Spacing.lg, pointerEvents: 'box-none' },
})
