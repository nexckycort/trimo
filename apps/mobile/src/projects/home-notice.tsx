import type { ReactNode } from 'react'
import { Text, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font, motion, radius, space } from '@/components/ui/tokens'
import { TAB_BAR_CLEARANCE } from '@/shell/tab-bar'
import { createStyles } from '@/theme/use-theme'

export function HomeNotice({
  testID,
  title,
  children,
}: {
  testID: string
  title: string
  children: ReactNode
}) {
  const styles = useStyles()
  const insets = useSafeAreaInsets()
  return (
    <Animated.View
      testID={testID}
      accessibilityLiveRegion='polite'
      entering={FadeIn.duration(motion.enterMs)}
      exiting={FadeOut.duration(motion.exitMs)}
      style={[styles.card, { bottom: insets.bottom + TAB_BAR_CLEARANCE }]}
    >
      <Text style={styles.title}>{title}</Text>
      <View style={styles.actions}>{children}</View>
    </Animated.View>
  )
}

const useStyles = createStyles((colors) => ({
  card: {
    position: 'absolute',
    alignSelf: 'center',
    width: '92%',
    maxWidth: 480,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  title: { ...font.body, color: colors.foreground, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: space.sm, marginLeft: 'auto' },
}))
