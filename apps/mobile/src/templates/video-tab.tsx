import {
  addStills,
  type Clip,
  coverSlot,
  fillSlot,
  formatSlotDuration,
  hasBackdrop,
  isBuiltInTemplate,
  isTunnel,
  type Project,
  setClipVolume,
  slotFit,
  swapCoveredSlots,
  swapSlots,
  type Template,
  templateSlots,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect, useRef, useState } from 'react'
import { Text, View } from 'react-native'
import {
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { toast } from '@/components/ui/toast-store'
import { VolumeControl } from '@/editor/audio/volume-control'
import { useEditor, useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { nestedStills, pickForSlot } from '@/lib/template-media'
import { createStyles } from '@/theme/use-theme'
import { SlotActions, type SlotPanel } from './slot-actions'
import { slotIndexAt } from './slot-drag'
import { SlotStrip } from './slot-strip'
import { SlotTrim } from './slot-trim'

export function VideoTab({
  template,
  onFrame,
}: {
  template: Template | null
  onFrame: (clipId: string) => void
}) {
  const styles = useStyles()
  const { edit, seek, pause, playRange, playheadUs } = useTool()
  const project = useProject()
  const slots = templateSlots(project)
  const { active, selected, setSelected } = useSlotAtPlayhead(
    slots.map((shown) => shown.startUs),
    playheadUs
  )
  const [panel, setPanel] = useState<SlotPanel | null>(null)
  const slot = slots[selected] ?? slots[0]
  const clip = project.clips.find((candidate) => candidate.id === slot?.clipId)

  const isVideo = slot?.kind === 'video'
  const shownPanel = panel === 'trim' && !isVideo ? null : panel
  const tunnel = isTunnel(project)

  const covers = project.clips.map((shown) => ({
    uri: project.assets[shown.assetId]?.uri,
    timeUs: shown.inUs,
  }))

  const select = (index: number) => {
    setSelected(index)
    const target = slots[index]
    if (target) seek(target.startUs)
  }

  const press = (index: number) => {
    const target = slots[index]
    if (!target || shownPanel === 'trim') {
      select(index)
      return
    }
    setSelected(index)
    void playRange({
      fromUs: target.startUs,
      toUs: Number.POSITIVE_INFINITY,
    })
  }

  const replace = async () => {
    if (!slot) return
    await pause()
    const asset = await pickForSlot(template?.id)
    if (!asset) return
    const current = useEditor.getState().history.present
    if (slotFit(current, slot.clipId, asset) !== 'fits') {
      void deleteMediaFiles([asset])
      toast(strings.templates.tooShort(formatSlotDuration(slot.durationUs)))
      return
    }
    const fill = (next: Project) => {
      const filled = fillSlot(next, slot.clipId, asset)
      return template && isBuiltInTemplate(template.id)
        ? coverSlot(filled, slot.clipId)
        : filled
    }
    const stills = await nestedStills(fill(current))
    edit((next) => addStills(fill(next), stills))
    seek(slot.startUs)
  }

  const swap = (from: number, to: number) => {
    const [first, second] = [slots[from], slots[to]]
    if (!first || !second) return
    const short = [
      { slot: first, asset: project.assets[second.assetId] },
      { slot: second, asset: project.assets[first.assetId] },
    ].find(
      ({ slot: into, asset }) =>
        asset && slotFit(project, into.clipId, asset) === 'tooShort'
    )
    if (short) {
      toast(
        strings.templates.tooShort(formatSlotDuration(short.slot.durationUs))
      )
      return
    }
    const swapMedia =
      template && isBuiltInTemplate(template.id) ? swapCoveredSlots : swapSlots
    edit((current) => swapMedia(current, first.clipId, second.clipId))
    select(to)
  }

  const toggle = (next: SlotPanel) => {
    void pause()
    setPanel((current) => (current === next ? null : next))
  }

  return (
    <View style={styles.tab}>
      <SlotStrip
        slots={slots}
        covers={covers}
        active={active}
        selected={selected}
        onPress={press}
        onSwap={swap}
        {...(hasBackdrop(project) && { firstName: strings.templates.backdrop })}
      />
      <SlotDetail
        panel={shownPanel}
        clip={clip}
        startUs={slot?.startUs ?? 0}
        isVideo={isVideo}
      />
      <SlotActions
        panel={shownPanel}
        canTrim={isVideo}
        onToggle={toggle}
        onReplace={replace}
        onFrame={
          clip && (!tunnel || selected === 0)
            ? () => {
                void pause()
                onFrame(clip.id)
              }
            : undefined
        }
      />
    </View>
  )
}

function SlotDetail({
  panel,
  clip,
  startUs,
  isVideo,
}: {
  panel: SlotPanel | null
  clip: Clip | undefined
  startUs: number
  isVideo: boolean
}) {
  const styles = useStyles()
  const { edit } = useTool()
  if (clip && panel === 'trim')
    return <SlotTrim key={clip.id} clipId={clip.id} startUs={startUs} />
  if (clip && panel === 'volume')
    return (
      <VolumeControl
        label={strings.audio.clipVolume}
        value={clip.volume}
        onCommit={(volume) =>
          edit((current) => setClipVolume(current, clip.id, volume))
        }
      />
    )
  return (
    <Text style={styles.hint}>
      {isVideo ? strings.templates.swapHint : strings.templates.trimPhoto}
    </Text>
  )
}

const useSlotAtPlayhead = (
  starts: readonly number[],
  playheadUs: SharedValue<number>
) => {
  const active = useDerivedValue(() => slotIndexAt(starts, playheadUs.get()))
  const [selected, setSelected] = useState(() => active.get())
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined)
  const settle = (index: number) => {
    clearTimeout(settling.current)
    settling.current = setTimeout(() => setSelected(index), SETTLE_MS)
  }
  useEffect(() => () => clearTimeout(settling.current), [])
  useAnimatedReaction(
    () => active.get(),
    (index, previous) => {
      if (previous !== null && index !== previous) scheduleOnRN(settle, index)
    }
  )
  return { active, selected, setSelected }
}

const SETTLE_MS = 150

const useStyles = createStyles((colors) => ({
  tab: { flex: 1, justifyContent: 'space-between' },
  hint: {
    color: colors.mutedForeground,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
}))
