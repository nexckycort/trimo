import { musicStartRange, setMusicStart } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { SliderValue } from '@/components/ui/slider'
import { useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { SongWave } from './song-wave'
import { TrimStrip } from './trim-strip'
import { formatTrimTime } from './trim-window'

export function MusicPart() {
  const styles = useStyles()
  const { edit, playRange } = useTool()
  const range = musicStartRange(useProject())
  const live = useSharedValue(range?.inUs ?? 0)

  if (!range || range.maxInUs === 0) return null
  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.label}>
          {strings.templates.nestedPhotos.musicPart}
        </Text>
        <SliderValue value={live} format={formatTrimTime} />
      </View>
      <TrimStrip
        inUs={range.inUs}
        lengthUs={range.lengthUs}
        maxInUs={range.maxInUs}
        live={live}
        accessibilityLabel={strings.templates.nestedPhotos.musicPart}
        onCommit={(inUs) => {
          edit((current) => setMusicStart(current, inUs))
          void playRange({ fromUs: 0, toUs: Number.POSITIVE_INFINITY })
        }}
      >
        <SongWave asset={range.asset} />
      </TrimStrip>
    </View>
  )
}

const useStyles = createStyles((colors) => ({
  panel: { gap: Spacing.xs, paddingHorizontal: Spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { flex: 1, color: colors.mutedForeground, fontSize: 13 },
}))
