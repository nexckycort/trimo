import {
  addStoryboardMarkers,
  cueInTimeline,
  MAX_SHOTS,
  moveShot,
  projectDurationUs,
  SHOT_STATUSES,
  type Shot,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { useCallback, useEffect } from 'react'
import {
  FlatList,
  type ListRenderItem,
  ScrollView,
  Text,
  View,
} from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { font } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool, useToolState } from '../tools/tool-context'
import { getToolState } from '../tools/tool-store'
import type { ToolContextValue } from '../tools/types'
import { ShotRow } from './shot-row'
import {
  commitShots,
  openStoryboard,
  setFilter,
  useStoryboard,
} from './storyboard-store'

const labels = strings.storyboard
const ADD = { ios: 'plus', android: 'add', web: 'add' } as const
const NO_SHOTS: readonly Shot[] = []

const jump = async (shot: Shot, tool: ToolContextValue) => {
  if (shot.cueUs === null) return
  if (tool.playing.get()) await tool.pause()
  tool.seek(shot.cueUs)
}

const edit = (shot: Shot, tool: ToolContextValue) => {
  if (tool.playing.get()) void tool.pause()
  useStoryboard.setState({ editing: shot })
}

const remove = (removing: Shot) => useStoryboard.setState({ removing })

const move = (shot: Shot, step: -1 | 1) => {
  const state = useStoryboard.getState()
  if (state.board === 'loading' || state.board._tag !== 'Ok') return
  commitShots(moveShot(state.board.shots, shot.id, step, state.filter))
}

export function StoryboardPanel() {
  const styles = useStyles()
  const tool = useTool()
  const projectId = useToolState((state) => state.project.id)
  const durationUs = useToolState((state) => projectDurationUs(state.project))
  const board = useStoryboard((state) => state.board)
  const filter = useStoryboard((state) => state.filter)
  const error = useStoryboard((state) => state.error)
  const shots =
    board !== 'loading' && board._tag === 'Ok' ? board.shots : NO_SHOTS
  const visible = shots.filter(
    (shot) => filter === 'all' || shot.status === filter
  )

  useEffect(() => openStoryboard(projectId), [projectId])

  const renderItem = useCallback<ListRenderItem<Shot>>(
    ({ item, index }) => (
      <ShotRow
        shot={item}
        number={shots.indexOf(item) + 1}
        canUp={index > 0}
        canDown={index < visible.length - 1}
        cue={
          item.cueUs === null
            ? 'none'
            : cueInTimeline(item.cueUs, durationUs)
              ? 'inside'
              : 'outside'
        }
        onJump={jump}
        onEdit={edit}
        onMove={move}
        onRemove={remove}
      />
    ),
    [durationUs, shots, visible.length]
  )

  if (board === 'loading') return null

  if (board._tag === 'ReadFailed')
    return (
      <Text accessibilityLiveRegion='polite' style={styles.error}>
        {labels.readFailed}
      </Text>
    )

  if (board._tag === 'Corrupt') {
    return (
      <View style={styles.body}>
        <Text accessibilityLiveRegion='polite' style={styles.error}>
          {error || labels.invalidSaved}
        </Text>
        <Button
          testID='storyboard-reset'
          onPress={() => useStoryboard.setState({ resetting: true })}
        >
          <ButtonText>{labels.reset}</ButtonText>
        </Button>
      </View>
    )
  }

  const add = () => {
    if (tool.playing.get()) void tool.pause()
    useStoryboard.setState({ editing: 'new' })
  }

  const copyCues = () => {
    const project = getToolState().project
    const next = addStoryboardMarkers(project, shots, randomUUID)
    const count = next.markers.length - project.markers.length
    if (count > 0) tool.edit(() => next)
    toast(count > 0 ? labels.markers(count) : labels.unchanged)
  }

  return (
    <FlatList
      testID='storyboard-list'
      data={visible}
      keyExtractor={shotKey}
      renderItem={renderItem}
      keyboardShouldPersistTaps='handled'
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={Separator}
      ListEmptyComponent={
        <Text style={styles.hint}>
          {shots.length === 0 ? labels.preflight : labels.noMatches}
        </Text>
      }
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.hint}>{labels.local}</Text>
          <Text style={styles.summary}>
            {labels.summary(
              shots.filter((shot) => shot.status !== 'planned').length,
              shots.filter((shot) => shot.status === 'inCut').length,
              shots.length
            )}
          </Text>
          {error ? (
            <Text accessibilityLiveRegion='polite' style={styles.error}>
              {error}
            </Text>
          ) : null}
          <Button
            testID='storyboard-add'
            disabled={shots.length >= MAX_SHOTS}
            onPress={add}
          >
            <ButtonIcon name={ADD} />
            <ButtonText>{labels.add}</ButtonText>
          </Button>
          {shots.length > 0 ? (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps='handled'
              >
                <ToggleGroup
                  type='single'
                  value={filter}
                  accessibilityLabel={labels.filter}
                  onValueChange={setFilter}
                >
                  <ToggleGroupItem value='all' accessibilityLabel={labels.all}>
                    <ToggleGroupItemText>{labels.all}</ToggleGroupItemText>
                  </ToggleGroupItem>
                  {SHOT_STATUSES.map((status) => (
                    <ToggleGroupItem
                      key={status}
                      value={status}
                      accessibilityLabel={labels.status[status]}
                    >
                      <ToggleGroupItemText>
                        {labels.status[status]}
                      </ToggleGroupItemText>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </ScrollView>
              <Button
                variant='secondary'
                disabled={
                  !shots.some((shot) => cueInTimeline(shot.cueUs, durationUs))
                }
                onPress={copyCues}
              >
                <ButtonText>{labels.mark}</ButtonText>
              </Button>
            </>
          ) : null}
        </View>
      }
    />
  )
}

const shotKey = (shot: Shot) => shot.id

function Separator() {
  return <View style={separatorStyle} />
}

const separatorStyle = { height: Spacing.sm } as const

const useStyles = createStyles((colors) => ({
  content: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  header: { gap: Spacing.sm, paddingBottom: Spacing.sm },
  body: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  hint: { ...font.label, fontWeight: '400', color: colors.mutedForeground },
  summary: { ...font.label, color: colors.foreground },
  error: { ...font.label, color: colors.destructive },
}))
