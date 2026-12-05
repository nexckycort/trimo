import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Platform, Pressable, Text } from 'react-native'
import { radius, space } from '@/components/ui/tokens'
import { createStyles, useColors } from '@/theme/use-theme'
import { useEditor } from '../editor-store'
import { useTool } from './tool-context'
import { getToolState, toolStateOf, useToolStore } from './tool-store'
import type { Tool } from './types'

export function ToolButton({ tool }: { tool: Tool }) {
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
      label={tool.label}
      symbol={tool.symbol}
      tint={
        !enabled
          ? colors.mutedForeground
          : tool.tone === 'destructive'
            ? colors.destructive
            : colors.foreground
      }
      disabled={!enabled}
      selected={active}
      onPress={press}
    />
  )
}

export function ToolbarItem({
  testID,
  label,
  symbol,
  tint,
  disabled = false,
  selected = false,
  onPress,
}: {
  testID?: string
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
        pressed && Platform.OS === 'ios' ? styles.pressed : null,
      ]}
    >
      <SymbolView name={symbol} size={22} tintColor={color} />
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
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  pressed: { backgroundColor: colors.pressed },
  label: { fontSize: 11, fontWeight: '500' },
}))
