import {
  type Asset,
  createProject,
  insertClips,
  type ProjectSummary,
  projectDurationUs,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native'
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
import { flushSave } from '@/lib/save-queue'
import { ShareProjectDialogs } from '@/project-io/share-project-dialogs'
import { useShareProject } from '@/project-io/use-share-project'
import { recordVideo } from '@/recorder/record-video'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { DeleteDialog } from './delete-dialog'
import { EmptyState } from './empty-state'
import { HomeHeader } from './home-header'
import { NewProjectButton, RecordVideoButton } from './new-project-button'
import { ProjectCard } from './project-card'
import { createRelativeDate } from './relative-date'
import { RenameDialog } from './rename-dialog'

const GAP = Spacing.md

const relativeDate = createRelativeDate(strings.relativeDate, locale)

export function ProjectsScreen() {
  const { push } = useRouter()
  const insets = useSafeAreaInsets()
  const cardWidth = (useWindowDimensions().width - Spacing.lg * 2 - GAP) / 2
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [loadedAt, setLoadedAt] = useState(0)
  const [renaming, setRenaming] = useState({ id: '', name: '', open: false })
  const [deleting, setDeleting] = useState({ id: '', open: false })
  const sharing = useShareProject()

  useFocusEffect(
    useCallback(() => {
      void flushSave()
        .then(listProjects)
        .then((loaded) => {
          setLoadedAt(Date.now())
          setProjects(loaded)
        })
    }, [])
  )

  const openProject = (id: string) =>
    push({ pathname: '/editor/[id]', params: { id } })

  const newProject = async () => createProjectWith(await pickMedia())

  const recordProject = async () => {
    const asset = await recordVideo()
    if (asset) await createProjectWith([asset])
  }

  const createProjectWith = async (assets: Asset[]) => {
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
    setRenaming((current) => ({ ...current, open: false }))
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

  const askRename = (id: string, name: string) =>
    setRenaming({ id, name, open: true })

  const askDelete = (id: string) => setDeleting({ id, open: true })

  if (!projects) return <View style={styles.screen} />

  return (
    <SafeAreaView edges={EDGES} style={styles.screen}>
      {projects.length === 0 ? (
        <>
          <View style={styles.emptyHeader}>
            <HomeHeader />
          </View>
          <EmptyState>
            <NewProjectButton onPress={newProject} />
            <RecordVideoButton onPress={recordProject} />
          </EmptyState>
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
              {
                paddingBottom:
                  insets.bottom + TAB_BAR_CLEARANCE + FAB_CLEARANCE,
              },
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
                  onRename={askRename}
                  onShare={sharing.start}
                  onDelete={askDelete}
                />
              )
            }}
          />
          <View
            style={[styles.fab, { bottom: insets.bottom + TAB_BAR_CLEARANCE }]}
          >
            <RecordVideoButton onPress={recordProject} />
            <NewProjectButton onPress={newProject} />
          </View>
        </>
      )}
      <RenameDialog
        open={renaming.open}
        name={renaming.name}
        onOpenChange={(open) =>
          setRenaming((current) => ({ ...current, open }))
        }
        onRename={(name) => rename(renaming.id, name)}
      />
      <ShareProjectDialogs sharing={sharing} />
      <DeleteDialog
        open={deleting.open}
        onOpenChange={(open) =>
          setDeleting((current) => ({ ...current, open }))
        }
        onDelete={() => remove(deleting.id)}
      />
    </SafeAreaView>
  )
}

const projectKey = (project: ProjectSummary) => project.id

const EDGES = ['top', 'left', 'right'] as const

const FAB_CLEARANCE = 96

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  emptyHeader: { paddingHorizontal: Spacing.lg },
  list: { paddingHorizontal: Spacing.lg, gap: Spacing.xl },
  row: { gap: GAP },
  fab: {
    position: 'absolute',
    right: Spacing.lg,
    flexDirection: 'row',
    gap: Spacing.sm,
    pointerEvents: 'box-none',
  },
})
