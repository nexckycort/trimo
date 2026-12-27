import { setSlotStart, slotStartRange } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { Text, View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { SliderValue } from '@/components/ui/slider'
import { useProject } from '@/editor/editor-store'
import { useTool } from '@/editor/tools/tool-context'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { Filmstrip } from './filmstrip'
import { TrimStrip } from './trim-strip'
import { formatTrimTime } from './trim-window'

export function SlotTrim({
  clipId,
  startUs,
}: {
  clipId: string
  startUs: number
}) {
  const styles = useStyles()
  const { edit, seek } = useTool()
  const project = useProject()
  const clip = project.clips.find((candidate) => candidate.id === clipId)
  const asset = clip && project.assets[clip.assetId]
  const range = slotStartRange(project, clipId)
  const live = useSharedValue(range?.inUs ?? 0)

  if (!asset || !range)
    return <Text style={styles.note}>{strings.templates.trimPhoto}</Text>
  if (range.maxInUs === 0)
    return <Text style={styles.note}>{strings.templates.trimExact}</Text>
  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.label}>{strings.templates.trimTitle}</Text>
        <SliderValue value={live} format={formatTrimTime} />
      </View>
      <TrimStrip
        inUs={range.inUs}
        lengthUs={range.lengthUs}
        maxInUs={range.maxInUs}
        live={live}
        accessibilityLabel={strings.templates.trimTitle}
        onCommit={(inUs) => {
          edit((current) => setSlotStart(current, clipId, inUs))
          seek(startUs)
        }}
      >
        <Filmstrip asset={asset} />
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
  label: { color: colors.mutedForeground, fontSize: 13 },
  note: {
    color: colors.mutedForeground,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: Spacing.lg,
  },
}))
