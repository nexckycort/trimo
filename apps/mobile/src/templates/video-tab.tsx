import {
  coverSlot,
  fillSlot,
  formatSlotDuration,
  isBuiltInTemplate,
  setClipVolume,
  slotFit,
  type Template,
  type TemplateSlot,
  templateSlots,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { toast } from '@/components/ui/toast-store'
import { VolumeControl } from '@/editor/audio/volume-control'
import { useEditor, useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { pickOneMedia } from '@/lib/media-import'
import { SlotChip } from './slot-chip'
import { SlotTrim } from './slot-trim'

export function VideoTab({ template }: { template: Template | null }) {
  const { edit, seek, pause } = useTool()
  const project = useProject()
  const slots = templateSlots(project)
  const [selected, setSelected] = useState(0)
  const [panel, setPanel] = useState<'trim' | 'volume' | null>(null)
  const slot = slots[selected] ?? slots[0]
  const clip = project.clips.find((candidate) => candidate.id === slot?.clipId)

  const select = (index: number) => {
    setSelected(index)
    const target = slots[index]
    if (target) seek(target.startUs)
  }

  const replace = async () => {
    if (!slot) return
    await pause()
    const asset = await pickOneMedia()
    if (!asset) return
    const current = useEditor.getState().history.present
    if (slotFit(current, slot.clipId, asset) !== 'fits') {
      deleteMediaFiles([asset])
      toast(strings.templates.tooShort(formatSlotDuration(slot.durationUs)))
      return
    }
    edit((next) => {
      const filled = fillSlot(next, slot.clipId, asset)
      return template && isBuiltInTemplate(template.id)
        ? coverSlot(filled, slot.clipId)
        : filled
    })
    seek(slot.startUs)
  }

  const toggle = (next: 'trim' | 'volume') =>
    setPanel((current) => (current === next ? null : next))

  return (
    <View style={styles.tab}>
      <FlatList
        horizontal
        data={slots}
        keyExtractor={slotKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}
        style={styles.stripList}
        renderItem={({ item, index }) => (
          <SlotChip
            index={index}
            durationUs={item.durationUs}
            uri={project.assets[item.assetId]?.uri}
            timeUs={project.clips[index]?.inUs ?? 0}
            selected={index === selected}
            invalid={false}
            onPress={select}
          />
        )}
      />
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

const slotKey = (slot: TemplateSlot) => slot.clipId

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

const styles = StyleSheet.create({
  tab: { flex: 1, justifyContent: 'space-between' },
  stripList: { flexGrow: 0 },
  strip: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.lg,
  },
})
