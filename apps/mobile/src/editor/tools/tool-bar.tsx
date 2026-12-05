import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, {
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { space } from '@/components/ui/tokens'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { useEditor } from '../editor-store'
import { toolsIn } from './registry'
import { MAX_LABEL_SCALE, ToolbarItem, ToolButton } from './tool-button'
import { useBarScope, useToolStore } from './tool-store'

export function ToolBar() {
  const styles = useStyles()
  const scope = useBarScope()
  const insets = useSafeAreaInsets()
  const fontScale = Math.min(useWindowDimensions().fontScale, MAX_LABEL_SCALE)
  const setSelection = useEditor((state) => state.setSelection)
  const closeMenu = useToolStore((state) => state.closeMenu)
  const nested = scope !== 'root'

  return (
    <View
      style={[
        styles.bar,
        { height: BAR_BASE + LABEL_LINE * fontScale + insets.bottom },
      ]}
    >
      <LayoutAnimationConfig skipEntering>
        <Animated.View
          key={scope}
          entering={ENTERING}
          exiting={EXITING}
          style={[styles.row, { bottom: insets.bottom }]}
        >
          {nested ? (
            <View style={styles.back}>
              <ToolbarItem
                label={strings.common.back}
                symbol={BACK}
                onPress={() =>
                  scope.startsWith('menu:') ? closeMenu() : setSelection(null)
                }
              />
            </View>
          ) : null}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tools}
          >
            {/* oxlint-disable-next-line react-doctor/rn-no-scrollview-mapped-list -- a scope holds a handful of tools */}
            {toolsIn(scope).map((tool) => (
              <ToolButton key={tool.id} tool={tool} />
            ))}
          </ScrollView>
        </Animated.View>
      </LayoutAnimationConfig>
    </View>
  )
}

const BAR_BASE = 50
const LABEL_LINE = 15

const ENTERING = FadeIn.duration(180)
const EXITING = FadeOut.duration(120)

const BACK = {
  ios: 'chevron.left.2',
  android: 'keyboard_double_arrow_left',
  web: 'keyboard_double_arrow_left',
} as const

const useStyles = createStyles((colors) => ({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.card,
  },
  row: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  back: {
    paddingRight: space.xs,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: colors.border,
  },
  tools: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: space.xs,
  },
}))
