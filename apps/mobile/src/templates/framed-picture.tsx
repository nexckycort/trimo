import type { Crop } from '@trimo/core'
import { media } from '@trimo/theme'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { useCover } from '@/projects/use-cover'
import { type Spans, zoomOf } from './slot-framing'

export type Frame = { width: number; height: number }

export function FramedPicture({
  uri,
  timeUs,
  crop,
  widest,
  frame,
  flipX,
  flipY,
  children,
}: {
  uri: string
  timeUs: number
  crop: SharedValue<Crop>
  widest: Spans
  frame: Frame
  flipX: boolean
  flipY: boolean
  children?: ReactNode
}) {
  const picture = useCover(uri, timeUs, PICTURE_SIZE)
  const width = frame.width / widest.x
  const height = frame.height / widest.y
  const placed = useAnimatedStyle(() => {
    const shown = crop.get()
    const zoom = zoomOf(shown, widest)
    return {
      transform: [
        { translateX: -shown.left * width * zoom },
        { translateY: -shown.top * height * zoom },
        { scale: zoom },
      ],
    }
  })
  return (
    <View style={[styles.frame, frame]}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [{ scaleX: flipX ? -1 : 1 }, { scaleY: flipY ? -1 : 1 }],
          },
        ]}
      >
        {picture ? (
          <Animated.Image
            source={{ uri: picture }}
            resizeMode='stretch'
            style={[styles.picture, { width, height }, placed]}
          />
        ) : null}
      </View>
      {children}
    </View>
  )
}

const PICTURE_SIZE = 1440

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: media.frame },
  picture: { position: 'absolute', transformOrigin: 'top left' },
})
