import type { TemplateSlot } from '@trimo/core'
import { media, Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { type FlatList, StyleSheet, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  type SharedValue,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { createStyles } from '@/theme/use-theme'
import { SlotChip } from './slot-chip'
import {
  CHIP_HEIGHT,
  CHIP_WIDTH,
  centerScroll,
  edgeScroll,
  slotAt,
  slotLeft,
} from './slot-drag'

const LIFT_DELAY_MS = 350
const LIFT_SCALE = 1.12

const lift = () => {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
}

const passNeighbour = () => {
  void Haptics.selectionAsync()
}

export type SlotCover = { uri: string | undefined; timeUs: number }

export function SlotStrip({
  slots,
  covers,
  fits,
  firstName,
  active,
  selected,
  onPress,
  onSwap,
}: {
  slots: readonly TemplateSlot[]
  covers: readonly SlotCover[]
  fits?: readonly boolean[]
  firstName?: string
  active: SharedValue<number>
  selected: number
  onPress: (index: number) => void
  onSwap: (from: number, to: number) => void
}) {
  const styles = useStyles()
  const count = slots.length
  const list = useAnimatedRef<FlatList<TemplateSlot>>()
  const [lifted, setLifted] = useState(-1)
  const from = useSharedValue(-1)
  const to = useSharedValue(-1)
  const fingerX = useSharedValue(0)
  const scrollX = useSharedValue(0)
  const width = useSharedValue(0)
  const browsing = useSharedValue(false)

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.set(event.contentOffset.x)
    },
    onBeginDrag: () => {
      browsing.set(true)
    },
    onEndDrag: () => {
      browsing.set(false)
    },
  })

  useAnimatedReaction(
    () => active.get(),
    (index, previous) => {
      if (previous === null || index === previous) return
      if (browsing.get() || from.get() >= 0) return
      scrollTo(list, centerScroll(index, width.get(), count), 0, true)
    }
  )

  const follow = () => {
    'worklet'
    const target = slotAt(fingerX.get() + scrollX.get(), count)
    if (target === to.get()) return
    to.set(target)
    scheduleOnRN(passNeighbour)
  }

  const autoScroll = useFrameCallback(() => {
    if (from.get() < 0) return
    const next = edgeScroll(fingerX.get(), width.get(), scrollX.get(), count)
    if (next === scrollX.get()) return
    scrollX.set(next)
    scrollTo(list, next, 0, false)
    follow()
  }, false)

  const setDragging = (index: number) => {
    setLifted(index)
    autoScroll.setActive(index >= 0)
  }

  const gesture = usePanGesture({
    activateAfterLongPress: LIFT_DELAY_MS,
    maxPointers: 1,
    onActivate: (event) => {
      const index = slotAt(event.x + scrollX.get(), count)
      fingerX.set(event.x)
      from.set(index)
      to.set(index)
      scheduleOnRN(lift)
      scheduleOnRN(setDragging, index)
    },
    onUpdate: (event) => {
      fingerX.set(event.x)
      follow()
    },
    onDeactivate: (event) => {
      if (event.canceled || from.get() === to.get()) return
      scheduleOnRN(onSwap, from.get(), to.get())
    },
    onFinalize: () => {
      if (from.get() < 0) return
      from.set(-1)
      to.set(-1)
      scheduleOnRN(setDragging, -1)
    },
  })

  const ghost = useAnimatedStyle(() => ({
    opacity: from.get() < 0 ? 0 : 1,
    transform: [
      { translateX: fingerX.get() - CHIP_WIDTH / 2 },
      { scale: LIFT_SCALE },
    ],
  }))
  const origin = useAnimatedStyle(() => ({
    opacity: from.get() < 0 ? 0 : 1,
    transform: [{ translateX: slotLeft(from.get()) - scrollX.get() }],
  }))
  const target = useAnimatedStyle(() => ({
    opacity: to.get() === from.get() ? 0 : 1,
    transform: [{ translateX: slotLeft(to.get()) - scrollX.get() }],
  }))

  const move = (index: number, step: 1 | -1) => {
    const next = index + step
    if (next >= 0 && next < count) onSwap(index, next)
  }

  const chipAt = (index: number, press: (at: number) => void) => (
    <SlotChip
      index={index}
      durationUs={slots[index]?.durationUs ?? 0}
      uri={covers[index]?.uri}
      timeUs={covers[index]?.timeUs ?? 0}
      active={active}
      selected={index === selected}
      {...(index === 0 && firstName !== undefined && { name: firstName })}
      invalid={fits?.[index] === false}
      onPress={press}
      onMove={move}
    />
  )

  return (
    <GestureDetector gesture={gesture}>
      <View
        testID='slot-strip'
        style={styles.strip}
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
      >
        <Animated.FlatList
          ref={list}
          horizontal
          data={slots}
          keyExtractor={slotKey}
          getItemLayout={slotLayout}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
          contentContainerStyle={styles.content}
          renderItem={({ index }) => chipAt(index, onPress)}
        />
        <Animated.View style={[styles.mark, styles.origin, origin]} />
        <Animated.View style={[styles.mark, styles.target, target]} />
        {lifted < 0 ? null : (
          <Animated.View
            accessibilityElementsHidden
            importantForAccessibility='no-hide-descendants'
            style={[styles.mark, ghost]}
          >
            {chipAt(lifted, onPress)}
          </Animated.View>
        )}
      </View>
    </GestureDetector>
  )
}

const slotKey = (slot: TemplateSlot) => slot.clipId

const slotLayout = (_: unknown, index: number) => ({
  length: CHIP_WIDTH,
  offset: slotLeft(index),
  index,
})

const useStyles = createStyles((colors) => ({
  strip: { height: CHIP_HEIGHT },
  content: { gap: Spacing.sm, paddingHorizontal: Spacing.lg },
  mark: {
    ...StyleSheet.absoluteFill,
    right: undefined,
    width: CHIP_WIDTH,
    borderRadius: 10,
    borderCurve: 'continuous',
    pointerEvents: 'none',
  },
  origin: { backgroundColor: media.scrim },
  target: { borderWidth: 4, borderColor: colors.tint },
}))
