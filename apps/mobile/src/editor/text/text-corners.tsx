import { media } from '@trimo/theme'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Pressable, StyleSheet, type ViewStyle } from 'react-native'
import { GestureDetector, type PanGesture } from 'react-native-gesture-handler'
import Animated, {
  type AnimatedStyle,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { stageInset } from '../preview-stage'
import { cornerNudge } from '../transform-geometry'

const CORNER = 26

type Size = { width: number; height: number }

export type TextBoxActions = {
  onDelete: () => void
  onEdit: () => void
  onDuplicate: () => void
}

export type DrawnText = {
  placement: { x: number; y: number }
  motion: { dx: number; dy: number } | null
  rotation: number
  scale: number
}

type CornerStyles = Record<
  'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight',
  AnimatedStyle<ViewStyle>
>

export const useTextCornerStyles = (
  drawn: Pick<SharedValue<DrawnText>, 'get'>,
  boxSize: Pick<SharedValue<Size>, 'get'>,
  frameSize: Pick<SharedValue<Size>, 'get'>
): CornerStyles => {
  const cornerStyle = (
    now: DrawnText,
    box: Size,
    frame: Size,
    inset: { x: number; y: number },
    signX: number,
    signY: number
  ) => {
    'worklet'
    const scale = Math.max(0.01, now.scale)
    const nudge = cornerNudge(
      {
        center: {
          x: (now.placement.x + (now.motion?.dx ?? 0)) * frame.width,
          y: (now.placement.y + (now.motion?.dy ?? 0)) * frame.height,
        },
        halfWidth: (box.width / 2) * scale,
        halfHeight: (box.height / 2) * scale,
        rotation: now.rotation,
      },
      signX,
      signY,
      { frame, inset },
      scale
    )
    return {
      transform: [
        { translateX: nudge.x },
        { translateY: nudge.y },
        { scale: 1 / scale },
      ],
    }
  }
  return {
    topLeft: useAnimatedStyle(() =>
      cornerStyle(
        drawn.get(),
        boxSize.get(),
        frameSize.get(),
        stageInset.get(),
        -1,
        -1
      )
    ),
    topRight: useAnimatedStyle(() =>
      cornerStyle(
        drawn.get(),
        boxSize.get(),
        frameSize.get(),
        stageInset.get(),
        1,
        -1
      )
    ),
    bottomLeft: useAnimatedStyle(() =>
      cornerStyle(
        drawn.get(),
        boxSize.get(),
        frameSize.get(),
        stageInset.get(),
        -1,
        1
      )
    ),
    bottomRight: useAnimatedStyle(() =>
      cornerStyle(
        drawn.get(),
        boxSize.get(),
        frameSize.get(),
        stageInset.get(),
        1,
        1
      )
    ),
  }
}

export function TextCorners({
  corners,
  resize,
  onDelete,
  onEdit,
  onDuplicate,
}: {
  corners: CornerStyles
  resize: PanGesture
} & TextBoxActions) {
  return (
    <>
      <CornerButton
        style={[styles.topLeft, corners.topLeft]}
        symbol={{ ios: 'xmark', android: 'close', web: 'close' }}
        label={strings.text.delete}
        onPress={onDelete}
      />
      <CornerButton
        style={[styles.topRight, corners.topRight]}
        symbol={{ ios: 'pencil', android: 'edit', web: 'edit' }}
        label={strings.text.edit}
        onPress={onEdit}
      />
      <CornerButton
        style={[styles.bottomLeft, corners.bottomLeft]}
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
          style={[styles.corner, styles.bottomRight, corners.bottomRight]}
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
