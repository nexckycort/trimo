import {
  type Crop,
  fillClip,
  fitClip,
  flipClip,
  layoutClips,
  NO_CROP,
  rotateClip,
  setClipCrop,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { useEffect } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useShallow } from 'zustand/react/shallow'
import { Button, ButtonText } from '@/components/ui/button'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { useSelectedClip, useTool } from '../tools/tool-context'
import { CropEdgeSlider } from './crop-edge-slider'
import { setCropRatio, useCropRatio } from './crop-store'
import { FramingAction } from './framing-action'
import {
  CROP_EDGES,
  CROP_RATIOS,
  type CropRatio,
  cropAspect,
  lockCrop,
} from './framing-math'
import { TransformSliders } from './transform-sliders'

export function TransformPanel() {
  const clip = useSelectedClip()
  const { edit, playheadUs } = useTool()
  if (!clip) return null
  const atPlayhead = (change: typeof fitClip) => () => {
    const timeUs = playheadUs.get()
    edit((current) => change(current, clip.id, timeUs))
  }
  return (
    <ScrollView>
      <View style={styles.actions}>
        <FramingAction
          label={strings.framing.fit}
          symbol={{
            ios: 'arrow.down.right.and.arrow.up.left',
            android: 'fit_screen',
            web: 'fit_screen',
          }}
          onPress={atPlayhead(fitClip)}
        />
        <FramingAction
          label={strings.framing.fill}
          symbol={{
            ios: 'arrow.up.left.and.arrow.down.right',
            android: 'fullscreen',
            web: 'fullscreen',
          }}
          onPress={atPlayhead(fillClip)}
        />
        <FramingAction
          label={strings.framing.rotate}
          symbol={{
            ios: 'rotate.right',
            android: 'rotate_90_degrees_cw',
            web: 'rotate_90_degrees_cw',
          }}
          onPress={atPlayhead(rotateClip)}
        />
        <FramingAction
          label={strings.framing.flipHorizontal}
          symbol={{
            ios: 'arrow.left.and.right.righttriangle.left.righttriangle.right',
            android: 'flip',
            web: 'flip',
          }}
          onPress={() => edit((current) => flipClip(current, clip.id, 'x'))}
        />
        <FramingAction
          label={strings.framing.flipVertical}
          symbol={{
            ios: 'arrow.up.and.down.righttriangle.up.righttriangle.down',
            android: 'flip',
            web: 'flip',
          }}
          onPress={() => edit((current) => flipClip(current, clip.id, 'y'))}
        />
      </View>
      <TransformSliders clip={clip} />
    </ScrollView>
  )
}

export function CropPanel() {
  const clip = useSelectedClip()
  const { edit, playheadUs, seek } = useTool()
  const ratio = useCropRatio(clip?.id)
  const source = useEditor(
    useShallow((state) => {
      const asset = clip && state.history.present.assets[clip.assetId]
      return { width: asset?.width ?? 0, height: asset?.height ?? 0 }
    })
  )
  const span = useEditor(
    useShallow((state) => {
      const placed = layoutClips(state.history.present.clips).find(
        (candidate) => candidate.id === state.selectedClipId
      )
      return { startUs: placed?.startUs ?? 0, endUs: placed?.endUs ?? 0 }
    })
  )

  useEffect(() => {
    const timeUs = playheadUs.get()
    if (timeUs < span.startUs || timeUs >= span.endUs) seek(span.startUs)
  }, [playheadUs, seek, span])

  if (!clip) return null
  const choose = (next: CropRatio) => {
    void Haptics.selectionAsync()
    setCropRatio(clip.id, next)
    const aspect = cropAspect(next, source)
    edit((current) =>
      setClipCrop(current, clip.id, lockCrop(clip.crop, aspect))
    )
  }
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
      <View style={styles.header}>
        <ToggleGroup
          type='single'
          value={ratio}
          accessibilityLabel={strings.framing.ratios}
          onValueChange={(value) => {
            const next = CROP_RATIOS.find((candidate) => candidate === value)
            if (next) choose(next)
          }}
        >
          {CROP_RATIOS.map((option) => (
            <ToggleGroupItem
              key={option}
              value={option}
              accessibilityLabel={
                option === 'free' ? strings.framing.free : option
              }
            >
              <ToggleGroupItemText>
                {option === 'free' ? strings.framing.free : option}
              </ToggleGroupItemText>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button
          variant='outline'
          size='sm'
          disabled={isUncropped(clip.crop)}
          onPress={() => {
            setCropRatio(clip.id, 'free')
            edit((current) => setClipCrop(current, clip.id, NO_CROP))
          }}
        >
          <ButtonText>{strings.framing.reset}</ButtonText>
        </Button>
      </View>
      <View>
        {CROP_EDGES.map((edge) => (
          <CropEdgeSlider
            key={edge}
            clipId={clip.id}
            crop={clip.crop}
            edge={edge}
            aspect={cropAspect(ratio, source)}
          />
        ))}
      </View>
    </ScrollView>
  )
}

const isUncropped = (crop: Crop) =>
  crop.left === 0 && crop.top === 0 && crop.right === 0 && crop.bottom === 0

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  panel: {
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  scroll: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
})
