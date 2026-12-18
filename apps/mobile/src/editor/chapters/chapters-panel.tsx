import {
  type Chapter,
  chaptersText,
  chapterTimeAt,
  insideVideo,
  MAX_CHAPTERS,
  projectEndUs,
  youtubeProblem,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect } from 'react'
import { FlatList, type ListRenderItem, Share, Text, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { font } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { shareChaptersFile } from '@/lib/chapters-storage'
import { createStyles } from '@/theme/use-theme'
import { useTool, useToolState } from '../tools/tool-context'
import { getToolState } from '../tools/tool-store'
import type { ToolContextValue } from '../tools/types'
import { ChapterRow } from './chapter-row'
import { openChapters, useChapters } from './chapters-store'

const labels = strings.chapters

const jump = async (chapter: Chapter, tool: ToolContextValue) => {
  if (tool.playing.get()) await tool.pause()
  if (insideVideo(chapter.timeUs, projectEndUs(getToolState().project)))
    tool.seek(chapter.timeUs)
}

const edit = (draft: Chapter, tool: ToolContextValue) => {
  if (tool.playing.get()) void tool.pause()
  useChapters.setState({ draft })
}

const remove = (removing: Chapter) => useChapters.setState({ removing })

export function ChaptersPanel() {
  const styles = useStyles()
  const tool = useTool()
  const projectId = useToolState((state) => state.project.id)
  const durationUs = useToolState((state) => projectEndUs(state.project))
  const chapters = useChapters((state) => state.chapters)
  const saving = useChapters((state) => state.saving)
  const readFailed = useChapters((state) => state.readFailed)

  useEffect(() => openChapters(projectId), [projectId])

  const renderItem = useCallback<ListRenderItem<Chapter>>(
    ({ item }) => (
      <ChapterRow
        chapter={item}
        available={insideVideo(item.timeUs, durationUs)}
        disabled={saving}
        onJump={jump}
        onEdit={edit}
        onRemove={remove}
      />
    ),
    [durationUs, saving]
  )

  if (!chapters) {
    return (
      <Text accessibilityLiveRegion='polite' style={[styles.hint, styles.pad]}>
        {readFailed ? labels.readError : labels.loading}
      </Text>
    )
  }

  const add = async () => {
    if (tool.playing.get()) await tool.pause()
    const endUs = projectEndUs(getToolState().project)
    const timeUs = chapterTimeAt(tool.playheadUs.get())
    useChapters.setState({
      draft: {
        id: randomUUID(),
        title: '',
        timeUs: insideVideo(timeUs, endUs) ? timeUs : 0,
      },
    })
  }

  const outside = chapters.some(
    (chapter) => !insideVideo(chapter.timeUs, durationUs)
  )
  const problem = youtubeProblem(chapters, durationUs)

  const share = (kind: 'text' | 'youtube') => {
    const endUs = projectEndUs(getToolState().project)
    if (chapters.some((chapter) => !insideVideo(chapter.timeUs, endUs))) {
      toast(labels.outside)
      return
    }
    const issue = kind === 'youtube' ? youtubeProblem(chapters, endUs) : null
    if (issue) {
      toast(labels[issue])
      return
    }
    const work =
      kind === 'youtube'
        ? Share.share({ message: chaptersText(chapters, 'second') })
        : shareChaptersFile(chaptersText(chapters, 'ms'), labels.shareFile)
    void work.catch(() => toast(labels.shareError))
  }

  return (
    <View style={styles.body}>
      <Button
        testID='chapter-add'
        onPress={() => void add()}
        disabled={saving || chapters.length >= MAX_CHAPTERS}
      >
        <ButtonIcon name={ADD} />
        <ButtonText>{labels.add}</ButtonText>
      </Button>
      {chapters.length > 0 ? (
        <View style={styles.actions}>
          <View style={styles.row}>
            <Button
              variant='secondary'
              style={styles.share}
              disabled={outside || saving}
              onPress={() => share('text')}
            >
              <ButtonText>{labels.shareFile}</ButtonText>
            </Button>
            <Button
              variant='secondary'
              style={styles.share}
              disabled={problem !== null || saving}
              onPress={() => share('youtube')}
            >
              <ButtonText>{labels.shareYouTube}</ButtonText>
            </Button>
          </View>
          <Text style={styles.hint} accessibilityLiveRegion='polite'>
            {problem ? labels[problem] : labels.ready}
          </Text>
        </View>
      ) : null}
      <FlatList
        data={chapters}
        keyExtractor={chapterKey}
        style={styles.list}
        keyboardShouldPersistTaps='handled'
        ListEmptyComponent={<Text style={styles.hint}>{labels.empty}</Text>}
        renderItem={renderItem}
      />
    </View>
  )
}

const chapterKey = (chapter: Chapter) => chapter.id
const ADD = { ios: 'plus', android: 'add', web: 'add' } as const

const useStyles = createStyles((colors) => ({
  body: {
    flex: 1,
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  pad: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  list: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  hint: { ...font.label, color: colors.mutedForeground },
  actions: { gap: Spacing.xs },
  share: { flex: 1 },
}))
