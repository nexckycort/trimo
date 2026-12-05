import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Pressable, StyleSheet, type ViewStyle } from 'react-native'
import { GestureDetector, type PanGesture } from 'react-native-gesture-handler'
import Animated, { type AnimatedStyle } from 'react-native-reanimated'
import { media } from '@/constants/theme'
import { strings } from '@/i18n/strings'

const CORNER = 26

export function TextCorners({
  counterScale,
  resize,
  onDelete,
  onEdit,
  onDuplicate,
}: {
  counterScale: AnimatedStyle<ViewStyle>
  resize: PanGesture
  onDelete: () => void
  onEdit: () => void
  onDuplicate: () => void
}) {
  return (
    <>
      <CornerButton
        style={[styles.topLeft, counterScale]}
        symbol={{ ios: 'xmark', android: 'close', web: 'close' }}
        label={strings.text.delete}
        onPress={onDelete}
      />
      <CornerButton
        style={[styles.topRight, counterScale]}
        symbol={{ ios: 'pencil', android: 'edit', web: 'edit' }}
        label={strings.text.edit}
        onPress={onEdit}
      />
      <CornerButton
        style={[styles.bottomLeft, counterScale]}
        symbol={{
          ios: 'plus.square.on.square',
          android: 'library_add',
          web: 'library_add',
        }}
        label={strings.text.duplicate}
        onPress={onDuplicate}
      />
      <GestureDetector gesture={resize}>
        <Animated.View
          accessible
          accessibilityLabel={strings.text.resize}
          hitSlop={8}
          style={[styles.corner, styles.bottomRight, counterScale]}
        >
          <SymbolView
            name={{
              ios: 'arrow.clockwise',
              android: 'rotate_right',
              web: 'rotate_right',
            }}
            size={13}
            tintColor={media.inverse}
          />
        </Animated.View>
      </GestureDetector>
    </>
  )
}

function CornerButton({
  style,
  symbol,
  label,
  onPress,
}: {
  style: (ViewStyle | AnimatedStyle<ViewStyle>)[]
  symbol: SymbolViewProps['name']
  label: string
  onPress: () => void
}) {
  return (
    <Animated.View style={[styles.corner, ...style]}>
      <Pressable
        accessibilityRole='button'
        accessibilityLabel={label}
        hitSlop={8}
        onPress={onPress}
        style={styles.button}
      >
        <SymbolView name={symbol} size={14} tintColor={media.inverse} />
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  corner: {
    position: 'absolute',
    width: CORNER,
    height: CORNER,
    borderRadius: CORNER / 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: media.foreground,
    boxShadow: `0 1px 3px ${media.handleShadow}`,
  },
  button: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topLeft: { left: -CORNER / 2, top: -CORNER / 2 },
  topRight: { right: -CORNER / 2, top: -CORNER / 2 },
  bottomLeft: { left: -CORNER / 2, bottom: -CORNER / 2 },
  bottomRight: { right: -CORNER / 2, bottom: -CORNER / 2 },
})
