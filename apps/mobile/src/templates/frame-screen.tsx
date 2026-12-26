import { type Clip, type Crop, hasBackdrop, type Project } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { useEffect, useState } from 'react'
import { BackHandler, StyleSheet, Text, View } from 'react-native'
import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { Slider, SliderValue } from '@/components/ui/slider'
import { strings } from '@/i18n/strings'
import { createStyles } from '@/theme/use-theme'
import { FrameStage } from './frame-stage'
import {
  centeredCrop,
  maxZoomOf,
  widestSpans,
  zoomedCrop,
  zoomOf,
} from './slot-framing'

export function FrameScreen({
  project,
  clip,
  onDone,
  onCancel,
}: {
  project: Project
  clip: Clip
  onDone: (crop: Crop) => void
  onCancel: () => void
}) {
  const styles = useStyles()
  const [widest] = useState(() => widestSpans(clip.crop))
  const maxZoom = maxZoomOf(widest)
  const startZoom = zoomOf(clip.crop, widest)
  const crop = useSharedValue(clip.crop)
  const zoom = useSharedValue(startZoom)

  useAnimatedReaction(
    () => zoom.get(),
    (next, previous) => {
      if (previous === null || next === previous) return
      crop.set(zoomedCrop(crop.get(), widest, next, CENTER))
    }
  )

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        onCancel()
        return true
      }
    )
    return () => subscription.remove()
  }, [onCancel])

  const zoomBy = (step: number) =>
    zoom.set(Math.min(Math.max(zoom.get() + step, 1), maxZoom))
  const reset = () => {
    crop.set(centeredCrop(widest))
    zoom.set(1)
  }

  return (
    <SafeAreaView style={styles.screen} accessibilityViewIsModal>
      <View style={styles.header}>
        <View style={styles.side}>
          <Button variant='ghost' onPress={onCancel}>
            <ButtonText>{strings.common.cancel}</ButtonText>
          </Button>
        </View>
        <Text style={styles.heading} accessibilityRole='header'>
          {strings.templates.frame}
        </Text>
        <View style={[styles.side, styles.end]}>
          <Button onPress={() => onDone(crop.get())}>
            <ButtonText>{strings.common.done}</ButtonText>
          </Button>
        </View>
      </View>
      <FrameStage
        project={project}
        clip={clip}
        crop={crop}
        zoom={zoom}
        widest={widest}
        maxZoom={maxZoom}
      />
      <View style={styles.controls}>
        <View style={styles.titles}>
          <Text style={styles.title}>{titleOf(project, clip)}</Text>
          <Text style={styles.hint}>{strings.templates.frameHint}</Text>
        </View>
        <View>
          <View style={styles.labels}>
            <Text style={styles.label}>{strings.templates.zoom}</Text>
            <SliderValue value={zoom} format={percent} style={styles.value} />
          </View>
          <View style={styles.zoom}>
            <Button
              variant='ghost'
              size='icon'
              accessibilityLabel={strings.templates.zoomOut}
              onPress={() => zoomBy(-ZOOM_STEP)}
            >
              <ButtonIcon name={MINUS} />
            </Button>
            <Slider
              value={startZoom}
              min={1}
              max={Math.max(maxZoom, 1 + ZOOM_STEP)}
              liveValue={zoom}
              disabled={maxZoom === 1}
              accessibilityLabel={strings.templates.zoom}
            />
            <Button
              variant='ghost'
              size='icon'
              accessibilityLabel={strings.templates.zoomIn}
              onPress={() => zoomBy(ZOOM_STEP)}
            >
              <ButtonIcon name={PLUS} />
            </Button>
          </View>
        </View>
        <Button variant='ghost' onPress={reset}>
          <ButtonIcon name={RESET} />
          <ButtonText>{strings.templates.resetFrame}</ButtonText>
        </Button>
      </View>
    </SafeAreaView>
  )
}

const titleOf = (project: Project, clip: Clip) => {
  const index = project.clips.findIndex((other) => other.id === clip.id)
  if (index === 0 && hasBackdrop(project)) return strings.templates.backdrop
  return project.assets[clip.assetId]?.kind === 'image'
    ? strings.templates.photoNumber(index + 1)
    : strings.templates.videoNumber(index + 1)
}

const percent = (zoom: number) => {
  'worklet'
  return `${Math.round(zoom * 100)}%`
}

const CENTER = { x: 0.5, y: 0.5 }
const ZOOM_STEP = 0.1
const MINUS = {
  ios: 'minus.circle',
  android: 'do_not_disturb_on',
  web: 'do_not_disturb_on',
} as const
const PLUS = {
  ios: 'plus.circle',
  android: 'add_circle',
  web: 'add_circle',
} as const
const RESET = {
  ios: 'arrow.counterclockwise',
  android: 'restart_alt',
  web: 'restart_alt',
} as const

const useStyles = createStyles((colors) => ({
  screen: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
  },
  side: { flex: 1, alignItems: 'flex-start' },
  end: { alignItems: 'flex-end' },
  heading: { color: colors.foreground, fontSize: 17, fontWeight: '700' },
  controls: {
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  titles: { alignItems: 'center', gap: Spacing.xs },
  title: { color: colors.foreground, fontSize: 20, fontWeight: '700' },
  hint: { color: colors.mutedForeground, fontSize: 13, textAlign: 'center' },
  labels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { color: colors.foreground, fontSize: 15 },
  value: { color: colors.foreground, fontSize: 15 },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
}))
