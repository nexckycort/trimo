import type { Shot } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { memo } from 'react'
import { Text, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { font, radius } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useTool } from '../tools/tool-context'
import type { ToolContextValue } from '../tools/types'
import { cueLabel } from './cue'

const labels = strings.storyboard
const EDIT = { ios: 'pencil', android: 'edit', web: 'edit' } as const
const UP = {
  ios: 'arrow.up',
  android: 'arrow_upward',
  web: 'arrow_upward',
} as const
const DOWN = {
  ios: 'arrow.down',
  android: 'arrow_downward',
  web: 'arrow_downward',
} as const
const DELETE = { ios: 'trash', android: 'delete', web: 'delete' } as const

export const ShotRow = memo(function ShotRow({
  shot,
  number,
  canUp,
  canDown,
  cue,
  onJump,
  onEdit,
  onMove,
  onRemove,
}: {
  shot: Shot
  number: number
  canUp: boolean
  canDown: boolean
  cue: 'none' | 'inside' | 'outside'
  onJump: (shot: Shot, tool: ToolContextValue) => void
  onEdit: (shot: Shot, tool: ToolContextValue) => void
  onMove: (shot: Shot, step: -1 | 1) => void
  onRemove: (shot: Shot) => void
}) {
  const styles = useStyles()
  const tool = useTool()
  const time =
    shot.cueUs === null ? '' : cueLabel(shot.cueUs, labels.decimalSeparator)
  return (
    <View style={styles.row}>
      <View style={styles.header}>
        <Text style={styles.number} maxFontSizeMultiplier={1.5}>
          {String(number).padStart(2, '0')}
        </Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText} maxFontSizeMultiplier={1.5}>
            {labels.status[shot.status]}
          </Text>
        </View>
      </View>
      <Text style={styles.title} maxFontSizeMultiplier={1.5}>
        {shot.title}
      </Text>
      {shot.notes ? (
        <Text
          style={styles.notes}
          numberOfLines={3}
          maxFontSizeMultiplier={1.5}
        >
          {shot.notes}
        </Text>
      ) : null}
      {cue === 'inside' ? (
        <View style={styles.cue}>
          <Button
            size='sm'
            variant='ghost'
            accessibilityLabel={labels.jump + ': ' + shot.title + ' ' + time}
            onPress={() => onJump(shot, tool)}
          >
            <ButtonText>{time}</ButtonText>
          </Button>
        </View>
      ) : (
        <Text
          style={cue === 'outside' ? styles.error : styles.hint}
          maxFontSizeMultiplier={1.5}
        >
          {cue === 'outside' ? time + ' · ' + labels.outside : labels.noCue}
        </Text>
      )}
      <View style={styles.actions}>
        <Button
          size='icon'
          variant='ghost'
          accessibilityLabel={labels.edit + ': ' + shot.title}
          onPress={() => onEdit(shot, tool)}
        >
          <ButtonIcon name={EDIT} />
        </Button>
        <Button
          size='icon'
          variant='ghost'
          accessibilityLabel={labels.up + ': ' + shot.title}
          disabled={!canUp}
          onPress={() => onMove(shot, -1)}
        >
          <ButtonIcon name={UP} />
        </Button>
        <Button
          size='icon'
          variant='ghost'
          accessibilityLabel={labels.down + ': ' + shot.title}
          disabled={!canDown}
          onPress={() => onMove(shot, 1)}
        >
          <ButtonIcon name={DOWN} />
        </Button>
        <Button
          size='icon'
          variant='ghost'
          accessibilityLabel={strings.common.delete + ': ' + shot.title}
          onPress={() => onRemove(shot)}
        >
          <ButtonIcon name={DELETE} />
        </Button>
      </View>
    </View>
  )
})

const useStyles = createStyles((colors) => ({
  row: {
    gap: Spacing.xs,
    padding: Spacing.md,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  number: { ...font.label, color: colors.mutedForeground },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.muted,
  },
  badgeText: { ...font.label, color: colors.foreground },
  title: { ...font.body, fontWeight: '600', color: colors.foreground },
  notes: { ...font.label, fontWeight: '400', color: colors.mutedForeground },
  cue: { flexDirection: 'row' },
  hint: { ...font.label, color: colors.mutedForeground },
  error: { ...font.label, color: colors.destructive },
  actions: { flexDirection: 'row', gap: Spacing.xs },
}))
