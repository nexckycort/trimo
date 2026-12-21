import { TEXT_SAFE_AREA } from '@trimo/core'
import { media } from '@trimo/theme'
import { StyleSheet, Text, View } from 'react-native'
import Animated, {
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { fontFamily } from '@/theme/fonts'
import type { Guides } from './guides'

const GUIDE_COLOR = media.guide

export function TextGuides({ guides }: { guides: SharedValue<Guides> }) {
  const vertical = useAnimatedStyle(() => ({
    opacity: guides.get().centerX ? 1 : 0,
  }))
  const horizontal = useAnimatedStyle(() => ({
    opacity: guides.get().centerY ? 1 : 0,
  }))
  const safeArea = useAnimatedStyle(() => ({
    opacity: guides.get().outside ? 1 : 0,
  }))
  return (
    <View pointerEvents='none' style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.safeArea, safeArea]}>
        <Text style={styles.hint}>{strings.text.safeArea}</Text>
      </Animated.View>
      <Animated.View style={[styles.vertical, vertical]} />
      <Animated.View style={[styles.horizontal, horizontal]} />
    </View>
  )
}

const styles = StyleSheet.create({
  vertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: '50%',
    width: 1.5,
    marginLeft: -0.75,
    backgroundColor: GUIDE_COLOR,
  },
  horizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1.5,
    marginTop: -0.75,
    backgroundColor: GUIDE_COLOR,
  },
  safeArea: {
    position: 'absolute',
    left: `${TEXT_SAFE_AREA.left * 100}%`,
    right: `${TEXT_SAFE_AREA.right * 100}%`,
    top: `${TEXT_SAFE_AREA.top * 100}%`,
    bottom: `${TEXT_SAFE_AREA.bottom * 100}%`,
    borderWidth: 1.5,
    borderColor: GUIDE_COLOR,
    alignItems: 'center',
    paddingTop: 6,
  },
  hint: {
    color: media.foreground,
    fontFamily: fontFamily.ui,
    fontSize: 12,
    textShadowColor: media.inverse,
    textShadowRadius: 3,
  },
})
