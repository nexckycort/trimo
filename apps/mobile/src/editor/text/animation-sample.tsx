import type { AnimatedText, TextAnimationKind, TextLoopKind } from '@trimo/core'
import { memo, type ReactNode, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { createStyles } from '@/theme/use-theme'
import { textAnimationAt } from '../timeline/text-animation'
import { CLOCK_US, SETTLED_US } from './animation-samples'
import { FontText } from './font-text'

const CYCLE_US = 1_800_000
const FONT_SIZE = 15
const FRAME = 250
const FIT_WIDTH = 28
const LETTERS = ['A', 'b', 'c']

export const useSampleClock = () => {
  const clock = useSharedValue(SETTLED_US)
  const reduced = useReducedMotion()
  useEffect(() => {
    if (reduced) return undefined
    clock.set(0)
    clock.set(
      withRepeat(
        withTiming(CLOCK_US, {
          duration: CLOCK_US / 1000,
          easing: Easing.linear,
        }),
        -1
      )
    )
    return () => clock.set(SETTLED_US)
  }, [clock, reduced])
  return clock
}

type SampleProps = {
  sample: AnimatedText
  clock: SharedValue<number>
  font: string
}

const stateAt = (sample: AnimatedText, clockUs: number) => {
  'worklet'
  return textAnimationAt(sample, sample.animLoop ? clockUs : clockUs % CYCLE_US)
}

export const AnimationSample = memo(function AnimationSample({
  kind,
  ...props
}: SampleProps & { kind: TextAnimationKind | TextLoopKind }) {
  return (
    <FitWidth>
      <KindSample kind={kind} {...props} />
    </FitWidth>
  )
})

function FitWidth({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1)
  return (
    <View style={layout.unbounded}>
      <View
        onLayout={(event) =>
          setScale(Math.min(1, FIT_WIDTH / event.nativeEvent.layout.width))
        }
        style={{ transform: [{ scale }] }}
      >
        {children}
      </View>
    </View>
  )
}

function KindSample({
  kind,
  ...props
}: SampleProps & { kind: TextAnimationKind | TextLoopKind }) {
  if (kind === 'typewriter' || kind === 'words' || kind === 'wave')
    return <LettersSample {...props} />
  if (kind === 'blur') return <BlurSample {...props} />
  if (kind === 'glow') return <GlowSample {...props} />
  return <MovingSample {...props} />
}

function MovingSample({ sample, clock, font }: SampleProps) {
  const style = useAnimatedStyle(() => {
    const now = stateAt(sample, clock.get())
    return {
      opacity: now.opacity,
      transform: [
        { translateX: now.dx * FRAME },
        { translateY: now.dy * FRAME },
        { scale: now.scale },
        { rotate: `${now.rotation}deg` },
      ],
    }
  })
  return (
    <Animated.View style={style}>
      <Glyphs font={font} />
    </Animated.View>
  )
}

function LettersSample(props: SampleProps) {
  return (
    <View style={layout.letters}>
      {LETTERS.map((letter, index) => (
        <Letter key={letter} {...props} letter={letter} index={index} />
      ))}
    </View>
  )
}

function Letter({
  sample,
  clock,
  font,
  letter,
  index,
}: SampleProps & { letter: string; index: number }) {
  const styles = useStyles()
  const glyph = useAnimatedStyle(() => {
    const now = stateAt(sample, clock.get())
    const reached = now.revealFraction * LETTERS.length - index
    return {
      opacity:
        now.revealBy === 'wordFade'
          ? Math.min(1, Math.max(0, reached))
          : Number(reached >= 1),
      transform: [
        {
          translateY:
            now.wave * 0.25 * FONT_SIZE * Math.sin(now.wavePhase - index * 1.2),
        },
      ],
    }
  })
  const cursor = useAnimatedStyle(() => {
    const now = stateAt(sample, clock.get())
    const shown = Math.floor(now.revealFraction * LETTERS.length)
    return { opacity: Number(now.cursor && shown === index + 1) }
  })
  return (
    <View>
      <Animated.View style={glyph}>
        <FontText font={font} style={styles.glyphs} allowFontScaling={false}>
          {letter}
        </FontText>
      </Animated.View>
      <Animated.View style={[styles.cursor, cursor]} />
    </View>
  )
}

const GHOSTS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
]

function BlurSample(props: SampleProps) {
  return (
    <View>
      {GHOSTS.map((offset) => (
        <Ghost key={`${offset.x},${offset.y}`} {...props} offset={offset} />
      ))}
    </View>
  )
}

function Ghost({
  sample,
  clock,
  font,
  offset,
}: SampleProps & { offset: { x: number; y: number } }) {
  const style = useAnimatedStyle(() => {
    const now = stateAt(sample, clock.get())
    const spread = now.blur * FONT_SIZE * 0.6
    return {
      opacity: now.opacity * (now.blur > 0 ? 0.4 : 1),
      transform: [
        { translateX: offset.x * spread },
        { translateY: offset.y * spread },
      ],
    }
  })
  return (
    <Animated.View
      style={[offset === GHOSTS[0] ? null : StyleSheet.absoluteFill, style]}
    >
      <Glyphs font={font} />
    </Animated.View>
  )
}

function GlowSample({ sample, clock, font }: SampleProps) {
  const styles = useStyles()
  const glyphs = useAnimatedStyle(() => ({
    opacity: stateAt(sample, clock.get()).opacity,
  }))
  const light = useAnimatedStyle(() => ({
    opacity: stateAt(sample, clock.get()).glow,
  }))
  return (
    <Animated.View style={glyphs}>
      <Glyphs font={font} />
      <Animated.View style={[StyleSheet.absoluteFill, light]}>
        <FontText
          font={font}
          style={[styles.glyphs, styles.light]}
          allowFontScaling={false}
        >
          {LETTERS.join('')}
        </FontText>
      </Animated.View>
    </Animated.View>
  )
}

function Glyphs({ font }: { font: string }) {
  const styles = useStyles()
  return (
    <FontText font={font} style={styles.glyphs} allowFontScaling={false}>
      {LETTERS.join('')}
    </FontText>
  )
}

const layout = StyleSheet.create({
  letters: { flexDirection: 'row' },
  unbounded: { width: 120, alignItems: 'center' },
})

const useStyles = createStyles((colors) => ({
  glyphs: { color: colors.foreground, fontSize: FONT_SIZE },
  light: {
    textShadowColor: colors.foreground,
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  cursor: {
    position: 'absolute',
    right: -1,
    top: 2,
    bottom: 2,
    width: 1.5,
    backgroundColor: colors.foreground,
  },
}))
