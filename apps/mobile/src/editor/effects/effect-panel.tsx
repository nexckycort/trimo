import {
  EFFECT_KINDS,
  type EffectKind,
  setClipEffect,
  setClipEffectIntensity,
  setEffectForAllClips,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { FlatList, StyleSheet, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'
import { FilterOption } from '../filters/filter-option'
import { IntensitySlider } from '../look/intensity-slider'
import { useSelectedClip, useTool } from '../tools/tool-context'

type Option = EffectKind | 'none'

export function EffectPanel() {
  const clip = useSelectedClip()
  const colors = useColors()
  const { edit } = useTool()
  if (!clip) return null
  const effect = clip.effect ?? null
  const choose = (option: Option) => {
    void Haptics.selectionAsync()
    edit((project) =>
      setClipEffect(project, clip.id, option === 'none' ? null : option)
    )
  }
  return (
    <View style={styles.panel}>
      <FlatList
        horizontal
        data={OPTIONS}
        extraData={effect?.kind}
        keyExtractor={optionKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={
              item === 'none'
                ? strings.effects.none
                : strings.effects.kinds[item]
            }
            selected={(effect?.kind ?? 'none') === item}
            onPress={() => choose(item)}
          >
            <SymbolView
              name={SYMBOLS[item]}
              size={18}
              tintColor={colors.foreground}
            />
          </FilterOption>
        )}
      />
      <View style={styles.footer}>
        {effect ? (
          <IntensitySlider
            label={strings.effects.intensity}
            value={effect.intensity}
            onCommit={(intensity) =>
              edit((project) =>
                setClipEffectIntensity(project, clip.id, intensity)
              )
            }
          />
        ) : (
          <View style={styles.spacer} />
        )}
        <Button
          variant='outline'
          size='sm'
          onPress={() =>
            edit((project) => setEffectForAllClips(project, effect))
          }
        >
          <ButtonText>{strings.effects.applyToAll}</ButtonText>
        </Button>
      </View>
    </View>
  )
}

const OPTIONS: readonly Option[] = ['none', ...EFFECT_KINDS]

const optionKey = (option: Option) => option

const SYMBOLS = {
  none: { ios: 'circle.slash', android: 'block', web: 'block' },
  glitch: {
    ios: 'rectangle.split.3x1',
    android: 'broken_image',
    web: 'broken_image',
  },
  shake: {
    ios: 'iphone.radiowaves.left.and.right',
    android: 'vibration',
    web: 'vibration',
  },
  flash: { ios: 'bolt.fill', android: 'flash_on', web: 'flash_on' },
  zoomPulse: {
    ios: 'plus.magnifyingglass',
    android: 'zoom_in',
    web: 'zoom_in',
  },
  vhs: { ios: 'tv', android: 'tv', web: 'tv' },
  motionBlur: { ios: 'wind', android: 'motion_blur', web: 'motion_blur' },
  vignette: { ios: 'circle.dashed', android: 'vignette', web: 'vignette' },
  sparkle: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  mirror: { ios: 'square.split.2x1', android: 'flip', web: 'flip' },
} as const

const styles = StyleSheet.create({
  panel: { gap: Spacing.sm, paddingBottom: Spacing.md },
  options: { paddingHorizontal: Spacing.sm },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  spacer: { flex: 1 },
})
