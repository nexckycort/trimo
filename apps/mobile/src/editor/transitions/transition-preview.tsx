import type { TransitionKind } from '@trimo/core'
import { StyleSheet, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { previewFlash, previewTile } from './preview-math'

const SIZE = 36

const tileStyle = (
  kind: TransitionKind,
  progress: number,
  incoming: boolean
) => {
  'worklet'
  const tile = previewTile(kind, progress, incoming)
  return {
    opacity: tile.opacity,
    transform: [
      { translateX: tile.x * SIZE },
      { translateY: tile.y * SIZE },
      { rotate: `${tile.rotate}deg` },
      { scale: tile.scale },
      { scaleX: tile.scaleX },
    ],
  }
}

export function TransitionPreview({
  kind,
  progress,
}: {
  kind: TransitionKind
  progress: SharedValue<number>
}) {
  const outgoing = useAnimatedStyle(() =>
    tileStyle(kind, progress.get(), false)
  )
  const incoming = useAnimatedStyle(() => tileStyle(kind, progress.get(), true))
  const flash = useAnimatedStyle(() => ({
    opacity: previewFlash(kind, progress.get()),
  }))
  return (
    <>
      <Animated.View style={[styles.tile, styles.outgoing, outgoing]}>
        <View style={styles.mark} />
      </Animated.View>
      <Animated.View
        style={[
          styles.tile,
          styles.incoming,
          kind === 'wipe' && styles.fromLeft,
          incoming,
        ]}
      >
        <View style={styles.mark} />
      </Animated.View>
      {kind === 'flash' && <Animated.View style={[styles.flash, flash]} />}
    </>
  )
}

const styles = StyleSheet.create({
  tile: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fromLeft: { transformOrigin: 'left' },
  outgoing: { backgroundColor: '#E0663A' },
  incoming: { backgroundColor: '#3A7BE0' },
  flash: { ...StyleSheet.absoluteFill, backgroundColor: '#FFFFFF' },
  mark: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
})
