import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'
import { useColors } from '@/theme/use-theme'
import type { useLaneScroll } from './use-lane-scroll'

export function TimelineViewport({
  height,
  viewport,
  children,
}: {
  height: number
  viewport: ReturnType<typeof useLaneScroll>['viewport']
  children: ReactNode
}) {
  const colors = useColors()
  return (
    <View
      testID='timeline'
      style={styles.viewport}
      onLayout={(event) => viewport.size.set(event.nativeEvent.layout.height)}
    >
      <Animated.View style={[{ height }, viewport.content]}>
        {children}
      </Animated.View>
      <Animated.View
        pointerEvents='none'
        style={[
          styles.indicator,
          { backgroundColor: colors.mutedForeground },
          viewport.indicator,
        ]}
      />
    </View>
  )
}
const styles = StyleSheet.create({
  viewport: { flexShrink: 1, overflow: 'hidden' },
  indicator: {
    position: 'absolute',
    top: 0,
    right: 2,
    width: 3,
    borderRadius: 2,
  },
})
