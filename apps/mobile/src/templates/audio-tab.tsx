import {
  type Asset,
  audioFits,
  type AudioSlot,
  audioSlots,
  fillAudioSlot,
  formatSlotDuration,
  isOriginalAudio,
  restoreAudioSlot,
  type Template,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { FlatList, Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { DropdownMenuButton } from '@/components/ui/dropdown-menu'
import { toast } from '@/components/ui/toast-store'
import { useEditor, useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { deleteMediaFiles } from '@/lib/media-cleanup'
import { createStyles } from '@/theme/use-theme'
import { SoundMenu } from './sound-menu'

export function AudioTab({ template }: { template: Template | null }) {
  const styles = useStyles()
  const { edit, seek } = useTool()
  const project = useProject()
  const slots = audioSlots(project)

  const replace = (slot: AudioSlot, asset: Asset) => {
    if (
      !audioFits(useEditor.getState().history.present, slot.audioClipId, asset)
    ) {
      void deleteMediaFiles([asset])
      toast(
        strings.templates.musicTooShort(formatSlotDuration(slot.durationUs))
      )
      return
    }
    edit((current) => fillAudioSlot(current, slot.audioClipId, asset))
    seek(slot.startUs)
  }

  if (slots.length === 0)
    return <Text style={styles.empty}>{strings.templates.noMusic}</Text>
  return (
    <FlatList
      data={slots}
      keyExtractor={audioKey}
      contentContainerStyle={styles.list}
      renderItem={({ item, index }) => (
        <View style={styles.row}>
          <Text style={styles.label} numberOfLines={1}>
            {`${strings.templates.music(index + 1)} · ${formatSlotDuration(item.durationUs)}`}
          </Text>
          {template ? (
            <Button
              variant='ghost'
              size='sm'
              disabled={isOriginalAudio(project, template, item.audioClipId)}
              onPress={() =>
                edit((current) =>
                  restoreAudioSlot(current, template, item.audioClipId)
                )
              }
            >
              <ButtonText>{strings.templates.original}</ButtonText>
            </Button>
          ) : null}
          <SoundMenu onPick={(asset) => replace(item, asset)}>
            <DropdownMenuButton variant='secondary' size='sm'>
              <ButtonText>{strings.templates.replaceMusic}</ButtonText>
            </DropdownMenuButton>
          </SoundMenu>
        </View>
      )}
    />
  )
}

const audioKey = (slot: AudioSlot) => slot.audioClipId

const useStyles = createStyles((colors) => ({
  list: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { flex: 1, color: colors.foreground, fontSize: 15 },
  empty: {
    color: colors.mutedForeground,
    fontSize: 14,
    textAlign: 'center',
    padding: Spacing.lg,
  },
}))
