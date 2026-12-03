import * as Haptics from 'expo-haptics'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Platform, Pressable, StyleSheet, Text } from 'react-native'
import { color, radius, space } from '@/components/ui/tokens'
import { useEditor } from '../editor-store'
import { useTool } from './tool-context'
import { getToolState, toolStateOf, useToolStore } from './tool-store'
import type { Tool } from './types'

export function ToolButton({ tool }: { tool: Tool }) {
  const context = useTool()
  const enabled = useEditor((state) =>
    tool.isEnabled ? tool.isEnabled(toolStateOf(state)) : true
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

  return (
    <ToolbarItem
      label={tool.label}
      symbol={tool.symbol}
      tint={
        !enabled
          ? color.mutedForeground
          : tool.tone === 'destructive'
            ? color.destructive
            : color.foreground
      }
      disabled={!enabled}
      selected={active}
      onPress={press}
    />
  )
}

export function ToolbarItem({
  label,
  symbol,
  tint = color.foreground,
  disabled = false,
  selected = false,
  onPress,
}: {
  label: string
  symbol: SymbolViewProps['name']
  tint?: string
  disabled?: boolean
  selected?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      android_ripple={RIPPLE}
      style={({ pressed }) => [
        styles.item,
        pressed && Platform.OS === 'ios' ? styles.pressed : null,
      ]}
    >
      <SymbolView name={symbol} size={22} tintColor={tint} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={MAX_LABEL_SCALE}
        style={[styles.label, { color: tint }]}
      >
        {label}
      </Text>
    </Pressable>
  )
}

export const MAX_LABEL_SCALE = 1.4

const RIPPLE = { color: color.ripple, borderless: true, radius: 36 }

const styles = StyleSheet.create({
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
  pressed: { backgroundColor: color.pressed },
  label: { fontSize: 11, fontWeight: '500' },
})
