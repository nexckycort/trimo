import { media, Spacing } from '@trimo/theme'
import { useEffect, useState } from 'react'
import { BackHandler, StatusBar, StyleSheet, View } from 'react-native'
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { strings } from '@/i18n/strings'
import { ThemeScope } from '@/theme/theme-scope'
import { Timecode } from '../timecode'
import { PlayButton } from '../transport'
import type { Playback } from '../use-playback'
import { FullscreenButton } from './fullscreen-button'
import { setPreviewFullscreen } from './fullscreen-store'
import { swipeExits } from './scrub'
import { ScrubBar } from './scrub-bar'

const exitFullscreen = () => setPreviewFullscreen(false)

export function FullscreenControls({
  playback,
  isPlaying,
  durationUs,
}: {
  playback: Playback
  isPlaying: boolean
  durationUs: number
}) {
  const { playheadUs, toggle } = playback
  const [shown, setShown] = useState(true)
  const insets = useSafeAreaInsets()
  const toggleShown = () => setShown((current) => !current)

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        exitFullscreen()
        return true
      }
    )
    return () => subscription.remove()
  }, [])

  const swipe = usePanGesture({
    activeOffsetY: [-24, 24],
    failOffsetX: [-24, 24],
    onDeactivate: (event) => {
      if (!event.canceled && swipeExits(event.translationY, event.velocityY))
        scheduleOnRN(exitFullscreen)
    },
  })

  const tap = useTapGesture({
    onDeactivate: (event) => {
      if (!event.canceled) scheduleOnRN(toggleShown)
    },
  })

  const gesture = useExclusiveGestures(swipe, tap)

  return (
    <ThemeScope name='dark'>
      <StatusBar hidden animated />
      <View testID='fullscreen' style={StyleSheet.absoluteFill}>
        <GestureDetector gesture={gesture}>
          <View
            style={styles.surface}
            accessible
            accessibilityRole='button'
            accessibilityLabel={
              shown ? strings.editor.hideControls : strings.editor.showControls
            }
            onAccessibilityTap={toggleShown}
          />
        </GestureDetector>
        {shown ? (
          <View
            style={[
              styles.bar,
              { paddingBottom: Math.max(insets.bottom, Spacing.sm) },
            ]}
          >
            <ScrubBar playback={playback} durationUs={durationUs} />
            <View style={styles.row}>
              <PlayButton isPlaying={isPlaying} onToggle={toggle} />
              <View style={styles.timecode}>
                <Timecode playheadUs={playheadUs} durationUs={durationUs} />
              </View>
              <FullscreenButton />
            </View>
          </View>
        ) : null}
      </View>
    </ThemeScope>
  )
}

const styles = StyleSheet.create({
  surface: { flex: 1 },
  bar: {
    paddingHorizontal: Spacing.md,
    backgroundColor: media.softScrim,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  timecode: { flex: 1 },
})
