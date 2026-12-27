import type { Asset, Project } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { FlatList, Text, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { Toaster } from '@/components/ui/toast'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { busyUntilEditorOpens, busyWhile } from '@/lib/busy'
import { importSharedMedia } from '@/lib/media-import'
import { reportAndReturn } from '@/lib/nexo'
import { listProjects } from '@/lib/project-storage'
import { deleteReceivedCopy } from '@/lib/received-files'
import { flushSave } from '@/lib/save-queue'
import { isFromTemplate } from '@/lib/template-storage'
import { saveNewProject } from '@/projects/new-project'
import { NewProjectButton } from '@/projects/new-project-button'
import type { ProjectRow } from '@/projects/project-list'
import { readable } from '@/shell/layout'
import { createStyles } from '@/theme/use-theme'
import { insertWhenOpened } from './pending-insertion'
import { ProjectOption } from './project-option'
import { sharedMediaUris } from './shared-media-route'

export function ShareScreen({ media }: { media: string }) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [loaded, setLoaded] = useState<{
    projects: ProjectRow[]
    at: number
    failed: boolean
  } | null>(null)

  const load = () => {
    void flushSave()
      .then(listProjects)
      .then((projects) =>
        setLoaded({
          projects: projects.filter(
            (project) => !project.unreadable && !isFromTemplate(project.id)
          ),
          at: Date.now(),
          failed: projects.some((project) => project.retryable),
        })
      )
      .catch((error: unknown) => {
        reportAndReturn('shared-media', null)(error)
        setLoaded({ projects: [], at: Date.now(), failed: true })
      })
  }
  useEffect(load, [])

  useEffect(
    () => () => sharedMediaUris(media).forEach(deleteReceivedCopy),
    [media]
  )

  const addTo = (projectFor: (assets: Asset[]) => string | Promise<Project>) =>
    busyWhile(async () => {
      const assets = await importSharedMedia(sharedMediaUris(media))
      if (assets.length === 0) return toast(strings.sharedMedia.failed)
      const target = await projectFor(assets)
      const id = typeof target === 'string' ? target : target.id
      busyUntilEditorOpens(typeof target === 'string' ? undefined : target)
      if (router.canDismiss()) router.dismissAll()
      router.push({ pathname: '/editor/[id]', params: { id } })
    }).catch((error: unknown) => {
      reportAndReturn('shared-media', null)(error)
      toast(strings.sharedMedia.failed)
    })

  const addToNew = () =>
    addTo((assets) =>
      saveNewProject(
        assets,
        (loaded?.projects ?? []).map((project) => project.name)
      )
    )

  const addToExisting = (id: string) =>
    void addTo((assets) => {
      insertWhenOpened(id, assets)
      return id
    })

  if (!loaded) return <View style={styles.screen} />

  return (
    <SafeAreaView testID='share' edges={EDGES} style={styles.screen}>
      <FlatList
        data={loaded.projects}
        keyExtractor={projectKey}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + Spacing.xl },
        ]}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.heading}>
              <Button
                variant='ghost'
                size='icon'
                accessibilityLabel={strings.common.cancel}
                onPress={() => router.back()}
              >
                <ButtonIcon name={CLOSE} />
              </Button>
              <View style={styles.titles}>
                <Text accessibilityRole='header' style={styles.title}>
                  {strings.sharedMedia.title}
                </Text>
                <Text style={styles.count}>
                  {strings.sharedMedia.count(sharedMediaUris(media).length)}
                </Text>
              </View>
            </View>
            <NewProjectButton onPress={() => void addToNew()} />
            {loaded.failed ? (
              <>
                <Text accessibilityRole='alert' style={styles.count}>
                  {strings.projects.listFailed}
                </Text>
                <Button
                  onPress={() => {
                    setLoaded(null)
                    load()
                  }}
                >
                  <ButtonText>{strings.export.tryAgain}</ButtonText>
                </Button>
              </>
            ) : null}
            {loaded.projects.length > 0 ? (
              <Text accessibilityRole='header' style={styles.section}>
                {strings.sharedMedia.existing}
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <ProjectOption
            project={item}
            loadedAt={loaded.at}
            onPress={addToExisting}
          />
        )}
      />
      <Toaster />
    </SafeAreaView>
  )
}

const projectKey = (project: ProjectRow) => project.id

const CLOSE = { ios: 'xmark', android: 'close', web: 'close' } as const

const EDGES = ['top', 'left', 'right'] as const

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { ...readable, paddingHorizontal: Spacing.lg },
  header: { gap: Spacing.lg },
  heading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  titles: { flex: 1 },
  title: { color: colors.foreground, fontSize: 24, fontWeight: '700' },
  count: { color: colors.mutedForeground, fontSize: 14 },
  section: {
    color: colors.foreground,
    fontSize: 17,
    fontWeight: '700',
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
}))
