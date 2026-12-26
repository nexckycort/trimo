import {
  type Asset,
  audioSlots,
  formatSlotDuration,
  removeTemplateMusic,
  setTemplateMusic,
  type Template,
  templateSong,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { DropdownMenuButton } from '@/components/ui/dropdown-menu'
import { useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { MusicPart } from './music-part'
import { SoundMenu } from './sound-menu'

export function MusicTab({ template }: { template: Template }) {
  const styles = useStyles()
  const { edit, seek } = useTool()
  const music = audioSlots(useProject())[0]
  const original = templateSong(template)
  const words = strings.templates.nestedPhotos

  const choose = (asset: Asset) => {
    edit((current) => setTemplateMusic(current, asset))
    seek(0)
  }

  const restoreButton = original ? (
    <Button variant='ghost' size='sm' onPress={() => choose(original)}>
      <ButtonText>{words.templateMusic}</ButtonText>
    </Button>
  ) : null
  const isOriginal = music?.assetId === original?.id

  if (!music)
    return (
      <View style={styles.empty}>
        <Text style={styles.hint}>{words.music}</Text>
        <SoundMenu onPick={choose}>
          <DropdownMenuButton>
            <ButtonText>{words.chooseMusic}</ButtonText>
          </DropdownMenuButton>
        </SoundMenu>
        {restoreButton}
      </View>
    )
  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <Text style={styles.label} numberOfLines={1}>
          {(isOriginal ? words.templateMusicLength : words.musicLength)(
            formatSlotDuration(music.durationUs)
          )}
        </Text>
        <Button
          variant='ghost'
          size='sm'
          onPress={() => edit(removeTemplateMusic)}
        >
          <ButtonText>{words.removeMusic}</ButtonText>
        </Button>
        <SoundMenu onPick={choose}>
          <DropdownMenuButton variant='secondary' size='sm'>
            <ButtonText>{words.changeMusic}</ButtonText>
          </DropdownMenuButton>
        </SoundMenu>
      </View>
      <MusicPart />
      {isOriginal ? null : restoreButton}
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  empty: {
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
  },
  panel: { gap: Spacing.md },
  hint: { color: colors.mutedForeground, fontSize: 14, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  label: { flex: 1, color: colors.foreground, fontSize: 15 },
}))
