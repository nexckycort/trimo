import {
  deleteOverlay,
  MAX_OVERLAY_SCALE,
  MIN_OVERLAY_SCALE,
  overlayEndUs,
  setTransformAt,
} from '@trimo/core'
import { media } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, View } from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import { strings } from '@/i18n/strings'
import { useEditor } from '../editor-store'
import { useMasking } from '../look/mask-store'
import { useReleasedId } from '../preview-sync'
import { transformAt } from '../timeline/keyframes'
import {
  TransformBox,
  TransformBoxCorner,
  TransformBoxOutline,
} from '../transform-box'
import { OverlayContent } from './overlay-content'

export function OverlayHandle({
  playheadUs,
}: {
  playheadUs: SharedValue<number>
}) {
  const selectedId = useEditor((state) => state.selectedOverlayId)
  const releasedId = useReleasedId(selectedId)
  return [releasedId, selectedId]
    .filter((id) => id !== null)
    .map((id) => <OverlayBox key={id} overlayId={id} playheadUs={playheadUs} />)
}

function OverlayBox({
  overlayId,
  playheadUs,
}: {
  overlayId: string
  playheadUs: SharedValue<number>
}) {
  const overlay = useEditor((state) =>
    state.history.present.overlays.find(
      (candidate) => candidate.id === overlayId
    )
  )
  const selected = useEditor((state) => state.selectedOverlayId === overlayId)
  const masking = useMasking()
  const asset = useEditor((state) =>
    overlay ? state.history.present.assets[overlay.assetId] : undefined
  )
  const edit = useEditor((state) => state.edit)
  if (!overlay) return null
  const aspect = asset && asset.width > 0 ? asset.height / asset.width : 1
  return (
    <View
      pointerEvents={selected ? 'box-none' : 'none'}
      accessibilityElementsHidden={!selected}
      importantForAccessibility={selected ? 'auto' : 'no-hide-descendants'}
      style={StyleSheet.absoluteFill}
    >
      <TransformBox
        placementAt={(timeUs) => {
          'worklet'
          return transformAt(overlay, timeUs)
        }}
        committed={overlay.transform}
        baseSize={(frame) => {
          'worklet'
          return { width: frame.width, height: frame.width * aspect }
        }}
        startUs={overlay.startUs}
        endUs={overlayEndUs(overlay)}
        minScale={MIN_OVERLAY_SCALE}
        maxScale={MAX_OVERLAY_SCALE}
        playheadUs={playheadUs}
        accessibilityLabel={strings.overlay.move}
        onPlace={(placement) => {
          const timeUs = playheadUs.get()
          edit((current) =>
            setTransformAt(current, overlay.id, timeUs, placement)
          )
        }}
      >
        {asset ? <OverlayContent overlay={overlay} asset={asset} /> : null}
        {selected && !masking ? <OverlayChrome overlayId={overlay.id} /> : null}
      </TransformBox>
    </View>
  )
}

function OverlayChrome({ overlayId }: { overlayId: string }) {
  const edit = useEditor((state) => state.edit)
  const selectOverlay = useEditor((state) => state.selectOverlay)
  return (
    <>
      <TransformBoxOutline />
      <TransformBoxCorner>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.overlay.delete}
          hitSlop={8}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
            edit((current) => deleteOverlay(current, overlayId))
            selectOverlay(null)
          }}
          style={styles.cornerButton}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            size={14}
            tintColor={media.inverse}
          />
        </Pressable>
      </TransformBoxCorner>
    </>
  )
}

const styles = StyleSheet.create({
  cornerButton: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
