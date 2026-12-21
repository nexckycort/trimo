import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { useState } from 'react'
import { Platform, Pressable, Text } from 'react-native'
import { useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { radius, space } from '@/components/ui/tokens'
import { createStyles, useColors } from '@/theme/use-theme'
import { useEditor } from '../editor-store'
import { insideRanges } from '../timeline/geometry'
import { useTool } from './tool-context'
import { getToolState, toolStateOf, useToolStore } from './tool-store'
import type { Tool, ToolState } from './types'

type ToolButtonProps = { tool: Tool; width?: number }

export function ToolButton({ tool, width }: ToolButtonProps) {
  return tool.playheadRanges ? (
    <PlayheadToolButton
      tool={tool}
      width={width}
      playheadRanges={tool.playheadRanges}
    />
  ) : (
    <StateToolButton tool={tool} width={width} />
  )
}

function PlayheadToolButton({
  tool,
  width,
  playheadRanges,
}: ToolButtonProps & {
  playheadRanges: (state: ToolState) => readonly number[]
}) {
  const { playheadUs } = useTool()
  const ranges = playheadRanges(useEditor(toolStateOf))
  const [inside, setInside] = useState(false)
  useAnimatedReaction(
    () => insideRanges(ranges, playheadUs.get()),
    (next, previous) => {
      if (next !== previous) scheduleOnRN(setInside, next)
    },
    [ranges]
  )
  return <StateToolButton tool={tool} width={width} disabled={!inside} />
}

function StateToolButton({
  tool,
  width,
  disabled = false,
}: ToolButtonProps & { disabled?: boolean }) {
  const colors = useColors()
  const context = useTool()
  const enabled = useEditor((state) =>
    tool.isEnabled ? tool.isEnabled(toolStateOf(state)) : true
  )
  const visible = useEditor((state) =>
    tool.isVisible ? tool.isVisible(toolStateOf(state)) : true
  )
  const active = useToolStore((state) => state.panelId === tool.id)
  const openPanel = useToolStore((state) => state.openPanel)
  const closePanel = useToolStore((state) => state.closePanel)
  const openMenu = useToolStore((state) => state.openMenu)
  const usable = enabled && !disabled

  const press = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    if ('menu' in tool) {
      openMenu(tool.menu)
      return
    }
    if (!('panel' in tool)) {
      void tool.onPress({ ...context, ...getToolState() })
      return
    }
    if (active) {
      closePanel()
      return
    }
    openPanel(tool.id)
  }

  if (!visible) return null
  return (
    <ToolbarItem
      testID={`tool-${tool.id}`}
      width={width}
      label={tool.label}
      symbol={tool.symbol}
      tint={
        !usable
          ? colors.mutedForeground
          : tool.tone === 'destructive'
            ? colors.destructive
            : colors.foreground
      }
      disabled={!usable}
      selected={active}
      onPress={press}
    />
  )
}

export function ToolbarItem({
  testID,
  width,
  label,
  symbol,
  tint,
  disabled = false,
  selected = false,
  onPress,
}: {
  testID?: string
  width?: number
  label: string
  symbol: SymbolViewProps['name']
  tint?: string
  disabled?: boolean
  selected?: boolean
  onPress: () => void
}) {
  const colors = useColors()
  const styles = useStyles()
  const color = tint ?? colors.foreground
  return (
    <Pressable
      testID={testID}
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: colors.ripple, borderless: true, radius: 36 }}
      style={({ pressed }) => [
        styles.item,
        width === undefined ? null : { width },
        pressed && Platform.OS === 'ios' ? styles.pressed : null,
      ]}
    >
      <SymbolView name={symbol} size={24} tintColor={color} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_LABEL_SCALE}
        style={[styles.label, { color }]}
      >
        {label}
      </Text>
    </Pressable>
  )
}

export const MAX_LABEL_SCALE = 1.4

const useStyles = createStyles((colors) => ({
  item: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
    minWidth: 64,
    paddingHorizontal: space.xs,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  pressed: { backgroundColor: colors.pressed },
  label: { fontSize: 12, fontWeight: '500' },
}))
