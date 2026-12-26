import {
  addStills,
  coverSlot,
  fillSlot,
  formatSlotDuration,
  isBuiltInTemplate,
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
import { useAnimatedReaction, useDerivedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { VolumeControl } from '@/editor/audio/volume-control'
import { useEditor, useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { nestedStills, pickForSlot } from '@/lib/template-media'
import { createStyles } from '@/theme/use-theme'
import { slotIndexAt } from './slot-drag'
import { SlotStrip } from './slot-strip'
import { SlotTrim } from './slot-trim'

export function VideoTab({ template }: { template: Template | null }) {
  const styles = useStyles()
  const { edit, seek, pause, playRange, playheadUs } = useTool()
  const project = useProject()
  const slots = templateSlots(project)
  const starts = slots.map((shown) => shown.startUs)
  const active = useDerivedValue(() => slotIndexAt(starts, playheadUs.get()))
  const [selected, setSelected] = useState(() => active.get())
  const [panel, setPanel] = useState<'trim' | 'volume' | null>(null)
  const slot = slots[selected] ?? slots[0]
  const clip = project.clips.find((candidate) => candidate.id === slot?.clipId)

  const covers = project.clips.map((shown) => ({
    uri: project.assets[shown.assetId]?.uri,
    timeUs: shown.inUs,
  }))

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

  const select = (index: number) => {
    setSelected(index)
    const target = slots[index]
    if (target) seek(target.startUs)
  }

  const press = (index: number) => {
    const target = slots[index]
    if (!target || panel === 'trim') {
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
      deleteMediaFiles([asset])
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

  const toggle = (next: 'trim' | 'volume') => {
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
      />
      {panel === null ? (
        <Text style={styles.hint}>
          {`${strings.templates.reframeHint}\n${strings.templates.swapHint}`}
        </Text>
      ) : null}
      {slot && clip && panel === 'trim' ? (
        <SlotTrim key={clip.id} clipId={clip.id} startUs={slot.startUs} />
      ) : null}
      {slot && clip && panel === 'volume' ? (
        <VolumeControl
          label={strings.audio.clipVolume}
          value={clip.volume}
          onCommit={(volume) =>
            edit((current) => setClipVolume(current, clip.id, volume))
          }
        />
      ) : null}
      <View style={styles.actions}>
        <Button variant='ghost' size='sm' onPress={replace}>
          <ButtonIcon name={REPLACE} />
          <ButtonText>{strings.timing.replace}</ButtonText>
        </Button>
        <Button
          variant={panel === 'trim' ? 'secondary' : 'ghost'}
          size='sm'
          accessibilityState={{ expanded: panel === 'trim' }}
          onPress={() => toggle('trim')}
        >
          <ButtonIcon name={TRIM} />
          <ButtonText>{strings.templates.trim}</ButtonText>
        </Button>
        <Button
          variant={panel === 'volume' ? 'secondary' : 'ghost'}
          size='sm'
          accessibilityState={{ expanded: panel === 'volume' }}
          onPress={() => toggle('volume')}
        >
          <ButtonIcon name={VOLUME} />
          <ButtonText>{strings.audio.volume}</ButtonText>
        </Button>
      </View>
    </View>
  )
}

const SETTLE_MS = 150

const REPLACE = {
  ios: 'arrow.triangle.2.circlepath',
  android: 'swap_horiz',
  web: 'swap_horiz',
} as const
const TRIM = {
  ios: 'scissors',
  android: 'content_cut',
  web: 'content_cut',
} as const
const VOLUME = {
  ios: 'speaker.wave.2',
  android: 'volume_up',
  web: 'volume_up',
} as const

const useStyles = createStyles((colors) => ({
  tab: { flex: 1, justifyContent: 'space-between' },
  hint: {
    color: colors.mutedForeground,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.lg,
  },
}))
