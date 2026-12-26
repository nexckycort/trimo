import {
  audioSlots,
  formatSlotDuration,
  removeTemplateMusic,
  setTemplateMusic,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { pickAudio } from '@/lib/media-import'
import { createStyles } from '@/theme/use-theme'
import { MusicPart } from './music-part'

export function MusicTab() {
  const styles = useStyles()
  const { edit, pause, seek } = useTool()
  const music = audioSlots(useProject())[0]
  const words = strings.templates.nestedPhotos

  const choose = async () => {
    await pause()
    const asset = await pickAudio()
    if (!asset) return
    edit((current) => setTemplateMusic(current, asset))
    seek(0)
  }

  if (!music)
    return (
      <View style={styles.empty}>
        <Text style={styles.hint}>{words.music}</Text>
        <Button onPress={choose}>
          <ButtonText>{words.chooseMusic}</ButtonText>
        </Button>
      </View>
    )
  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <Text style={styles.label} numberOfLines={1}>
          {words.musicLength(formatSlotDuration(music.durationUs))}
        </Text>
        <Button
          variant='ghost'
          size='sm'
          onPress={() => edit(removeTemplateMusic)}
        >
          <ButtonText>{words.removeMusic}</ButtonText>
        </Button>
        <Button variant='secondary' size='sm' onPress={choose}>
          <ButtonText>{words.changeMusic}</ButtonText>
        </Button>
      </View>
      <MusicPart />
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
