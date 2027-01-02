import { type Asset, type ProjectSort, visibleProjects } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import * as Haptics from 'expo-haptics'
import { useFocusEffect, useRouter } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useCallback, useEffect, useState } from 'react'
import { BackHandler, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { TrimoEngine } from 'trimo-engine'
import { NameDialog } from '@/components/name-dialog'
import { Toaster } from '@/components/ui/toast'
import { toast } from '@/components/ui/toast-store'
import { locale, strings } from '@/i18n/strings'
import { busyUntilEditorOpens, busyWhile } from '@/lib/busy'
import { pickMedia } from '@/lib/media-import'
import { reportError } from '@/lib/nexo'
import {
  deleteProject,
  duplicateProject,
  listProjects,
  renameProject,
} from '@/lib/project-storage'
import { flushSave } from '@/lib/save-queue'
import { isFromTemplate } from '@/lib/template-storage'
import { ShareProjectDialogs } from '@/project-io/share-project-dialogs'
import { useShareProject } from '@/project-io/use-share-project'
import { recordVideo } from '@/recorder/record-video'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { saveProjectAsTemplate } from '@/templates/templates-store'
import { createStyles } from '@/theme/use-theme'
import { DeleteDialog } from './delete-dialog'
import { EmptyState } from './empty-state'
import { HomeHeader } from './home-header'
import { HomeHero } from './home-hero'
import { saveNewProject } from './new-project'
import { NewProjectButton, RecordVideoButton } from './new-project-button'
import { ProjectGrid } from './project-grid'
import {
  type ProjectActions,
  type ProjectRow,
  toProjectRow,
} from './project-list'
import { ProjectsToolbar } from './projects-toolbar'
import { RecentsHeader } from './recents-header'
import { StoreUpdateDialog } from './store-update-dialog'
import { UpdateReadyNotice } from './update-ready-notice'
import { useStorageUpkeep } from './use-storage-upkeep'

const RECENTS = 6

const collator = new Intl.Collator(locale, {
  sensitivity: 'base',
  numeric: true,
})

export function ProjectsScreen() {
  const styles = useStyles()
  const { push } = useRouter()
  const insets = useSafeAreaInsets()
  const [projects, setProjects] = useState<ProjectRow[] | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<ProjectSort>('recent')
  const [showAll, setShowAll] = useState(false)
  const [loadedAt, setLoadedAt] = useState(0)
  const [renaming, setRenaming] = useState({ id: '', name: '', open: false })
  const [deleting, setDeleting] = useState({ id: '', open: false })
  const sharing = useShareProject()
  useStorageUpkeep()

  const refresh = useCallback(() => {
    void flushSave()
      .then(listProjects)
      .then((loaded) => {
        setLoadedAt(Date.now())
        setProjects(loaded)
      })
      .catch((error: unknown) => {
        reportError(error, { area: 'project-list' })
        setProjects((current) => current ?? [])
        toast(strings.projects.listFailed)
      })
  }, [])
  useFocusEffect(refresh)

  const listed = projects !== null
  useEffect(() => {
    if (!listed) return undefined
    TrimoEngine.reportFullyDrawn()
    const idle = requestIdleCallback(
      () => void import('@/editor/editor-screen')
    )
    return () => cancelIdleCallback(idle)
  }, [listed])

  const openProject = (id: string) => {
    TrimoEngine.traceBegin('open-project')
    push({
      pathname: isFromTemplate(id) ? '/template-editor/[id]' : '/editor/[id]',
      params: { id },
    })
  }

  const newProject = () =>
    busyWhile(async () => createProjectWith(await pickMedia()))

  const recordProject = async () => {
    const asset = await recordVideo()
    if (asset) await busyWhile(() => createProjectWith([asset]))
  }

  const createProjectWith = async (assets: Asset[]) => {
    if (assets.length === 0) return
    const project = await saveNewProject(
      assets,
      (projects ?? []).map((row) => row.name)
    )
    busyUntilEditorOpens(project)
    openProject(project.id)
  }

  const rename = (id: string, name: string) => {
    setRenaming((current) => ({ ...current, open: false }))
    void renameProject(id, name)
      .catch((error: unknown) => {
        reportError(error, { area: 'project-rename' })
        toast(strings.projects.saveFailed)
      })
      .then(refresh)
  }

  const duplicate = async (id: string, name: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    await flushSave()
    const copy = await duplicateProject(id, {
      id: randomUUID(),
      name: strings.projects.copyName(name),
      now: Date.now(),
    })
    if (copy) setProjects((current) => [toProjectRow(copy), ...(current ?? [])])
  }

  const remove = (id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    void deleteProject(id)
      .catch((error: unknown) => {
        reportError(error, { area: 'project-delete' })
        toast(strings.projects.deleteFailed)
      })
      .then(refresh)
  }

  const closeAll = () => {
    setShowAll(false)
    setQuery('')
  }

  useFocusEffect(
    useCallback(() => {
      if (!showAll) return undefined
      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          setShowAll(false)
          setQuery('')
          return true
        }
      )
      return () => subscription.remove()
    }, [showAll])
  )

  const actions: ProjectActions = {
    open: openProject,
    rename: (id, name) => setRenaming({ id, name, open: true }),
    duplicate: (id, name) => void duplicate(id, name),
    share: sharing.start,
    sendToPc: (id) => push({ pathname: '/connect', params: { projectId: id } }),
    saveAsTemplate: (id) => void saveAsTemplate(id),
    remove: (id) => setDeleting({ id, open: true }),
  }

  if (!projects) return <View style={styles.screen} />

  const bottomClearance = insets.bottom + TAB_BAR_CLEARANCE
  const recent = visibleProjects(projects, '', 'recent', collator)
  const latest = recent[0]

  return (
    <SafeAreaView
      testID='home'
      edges={EDGES}
      style={styles.screen}
      onLayout={() => void SplashScreen.hideAsync()}
    >
      {projects.length === 0 ? (
        <>
          <View style={styles.emptyHeader}>
            <HomeHeader onRecord={recordProject} />
          </View>
          <View style={[styles.empty, { paddingBottom: bottomClearance }]}>
            <EmptyState>
              <NewProjectButton onPress={newProject} />
              <RecordVideoButton onPress={recordProject} />
            </EmptyState>
          </View>
        </>
      ) : showAll ? (
        <ProjectGrid
          key='all'
          projects={visibleProjects(projects, query, sort, collator)}
          loadedAt={loadedAt}
          actions={actions}
          header={
            <ProjectsToolbar
              query={query}
              onQueryChange={setQuery}
              sort={sort}
              onSortChange={setSort}
              onBack={closeAll}
            />
          }
          empty={
            <Text style={styles.noResults}>
              {strings.projects.noResults(query.trim())}
            </Text>
          }
        />
      ) : (
        <ProjectGrid
          key='home'
          projects={recent.slice(1, 1 + RECENTS)}
          loadedAt={loadedAt}
          actions={actions}
          header={
            <>
              <HomeHeader onRecord={recordProject} />
              {latest ? <HomeHero project={latest} actions={actions} /> : null}
              <View style={styles.newProject}>
                <NewProjectButton onPress={newProject} />
              </View>
              {recent.length > 1 ? (
                <RecentsHeader onSeeAll={() => setShowAll(true)} />
              ) : null}
            </>
          }
        />
      )}
      <NameDialog
        title={strings.projects.renameTitle}
        required
        label={strings.projects.nameLabel}
        open={renaming.open}
        name={renaming.name}
        onOpenChange={(open) =>
          setRenaming((current) => ({ ...current, open }))
        }
        onSave={(name) => rename(renaming.id, name)}
      />
      <ShareProjectDialogs sharing={sharing} />
      <DeleteDialog
        title={strings.projects.deleteTitle}
        message={strings.projects.deleteMessage}
        open={deleting.open}
        onOpenChange={(open) =>
          setDeleting((current) => ({ ...current, open }))
        }
        onDelete={() => remove(deleting.id)}
      />
      {listed &&
      !showAll &&
      !renaming.open &&
      !deleting.open &&
      sharing.phase.tag === 'Idle' ? (
        <StoreUpdateDialog />
      ) : null}
      <UpdateReadyNotice />
      <Toaster />
    </SafeAreaView>
  )
}

const saveAsTemplate = async (id: string) => {
  const template = await busyWhile(() => saveProjectAsTemplate(id)).catch(
    () => null
  )
  toast(
    template
      ? strings.templates.saved(template.name)
      : strings.templates.saveFailed
  )
}

const EDGES = ['top', 'left', 'right'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  emptyHeader: { paddingHorizontal: Spacing.lg },
  empty: { flex: 1 },
  newProject: { paddingTop: Spacing.lg, paddingBottom: Spacing.xl },
  noResults: {
    color: colors.mutedForeground,
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: Spacing.xl,
  },
}))
