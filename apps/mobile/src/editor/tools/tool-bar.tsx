import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { isWide } from '@/shell/layout'
import { createStyles } from '@/theme/use-theme'
import { toolsIn } from './registry'
import { MAX_LABEL_SCALE, ToolbarItem, ToolButton } from './tool-button'
import { useBarScope, useToolStore } from './tool-store'

export function ToolBar() {
  const styles = useStyles()
  const scope = useBarScope()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const fontScale = Math.min(window.fontScale, MAX_LABEL_SCALE)
  const closeMenu = useToolStore((state) => state.closeMenu)
  const tools = toolsIn(scope)
  const inMenu = scope.startsWith('menu:')
  const wide = isWide(window.width)
  const cell =
    wide || inMenu
      ? undefined
      : Math.max(MIN_CELL, window.width / VISIBLE_TOOLS)

  return (
    <View
      testID='tool-bar'
      style={[
        styles.bar,
        { height: BAR_BASE + LABEL_LINE * fontScale + insets.bottom },
      ]}
    >
      <View key={scope} style={[styles.row, { bottom: insets.bottom }]}>
        {inMenu ? (
          <View style={styles.back}>
            <ToolbarItem
              label={strings.common.back}
              symbol={BACK}
              onPress={closeMenu}
            />
          </View>
        ) : null}
        <FlatList
          horizontal
          data={tools}
          keyExtractor={(tool) => tool.id}
          renderItem={({ item }) => <ToolButton tool={item} width={cell} />}
          initialNumToRender={
            cell !== undefined && (scope === 'root' || scope === 'clip')
              ? VISIBLE_TOOLS + 1
              : tools.length
          }
          windowSize={3}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={wide ? styles.wideTools : styles.tools}
        />
      </View>
    </View>
  )
}

const BAR_BASE = 50
const LABEL_LINE = 15
const VISIBLE_TOOLS = 5
const MIN_CELL = 64
const BACK_WIDTH = 64

const BACK = {
  ios: 'chevron.left.2',
  android: 'keyboard_double_arrow_left',
  web: 'keyboard_double_arrow_left',
} as const

const useStyles = createStyles((colors) => ({
  bar: { backgroundColor: colors.background },
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    width: BACK_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
  },
  tools: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  wideTools: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xl,
  },
}))
