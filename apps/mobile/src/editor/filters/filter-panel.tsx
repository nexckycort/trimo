import {
  addLut,
  chooseClipFilter,
  chooseClipLut,
  type Clip,
  copyClipLookToAll,
  DEFAULT_LUT_INTENSITY,
  FILTER_KINDS,
  type FilterKind,
  filterIntensityOf,
  type Lut,
  setClipFilterIntensity,
  setClipLut,
} from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { Alert, FlatList, StyleSheet, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { IntensitySlider } from '../look/intensity-slider'
import { pickLut } from '../look/lut-import'
import { useSelectedClip, useTool, useToolState } from '../tools/tool-context'
import { FilterOption } from './filter-option'

type Option =
  | { type: 'preset'; kind: FilterKind | null }
  | { type: 'lut'; lut: Lut }
  | { type: 'import' }

export function FilterPanel() {
  const clip = useSelectedClip()
  const luts = useToolState((state) => state.project.luts)
  const { edit, pause } = useTool()
  if (!clip) return null
  const selected = clip.lut ? clip.lut.lutId : (clip.filter ?? 'none')
  const options: Option[] = [
    ...PRESETS,
    ...Object.values(luts ?? {}).map((lut) => ({ type: 'lut' as const, lut })),
    IMPORT,
  ]
  const importLut = async (target: Clip) => {
    await pause()
    const picked = await pickLut()
    if (picked._tag === 'Invalid') {
      Alert.alert(strings.look.invalidLut)
      return
    }
    if (picked._tag !== 'Picked') return
    edit((project) =>
      chooseClipLut(addLut(project, picked.lut), target.id, {
        lutId: picked.lut.id,
        intensity: DEFAULT_LUT_INTENSITY,
      })
    )
  }
  const choose = async (option: Option) => {
    if (option.type === 'import') return importLut(clip)
    void Haptics.selectionAsync()
    edit((project) =>
      option.type === 'lut'
        ? chooseClipLut(project, clip.id, {
            lutId: option.lut.id,
            intensity: DEFAULT_LUT_INTENSITY,
          })
        : chooseClipFilter(project, clip.id, option.kind)
    )
  }
  return (
    <View style={styles.panel}>
      <FlatList
        horizontal
        data={options}
        extraData={selected}
        keyExtractor={optionKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={optionLabel(item)}
            selected={optionKey(item) === selected}
            onPress={() => void choose(item)}
          >
            <OptionSwatch option={item} />
          </FilterOption>
        )}
      />
      <View style={styles.footer}>
        <ClipIntensity clip={clip} />
        <Button
          variant='outline'
          size='sm'
          onPress={() => edit((project) => copyClipLookToAll(project, clip.id))}
        >
          <ButtonText>{strings.filters.applyToAll}</ButtonText>
        </Button>
      </View>
    </View>
  )
}

function ClipIntensity({ clip }: { clip: Clip }) {
  const { edit } = useTool()
  const lut = clip.lut
  if (lut)
    return (
      <IntensitySlider
        label={strings.look.lutIntensity}
        value={lut.intensity}
        onCommit={(intensity) =>
          edit((project) =>
            setClipLut(project, clip.id, { lutId: lut.lutId, intensity })
          )
        }
      />
    )
  if (clip.filter)
    return (
      <IntensitySlider
        label={strings.filters.intensity}
        value={filterIntensityOf(clip)}
        onCommit={(intensity) =>
          edit((project) => setClipFilterIntensity(project, clip.id, intensity))
        }
      />
    )
  return <View style={styles.spacer} />
}

function OptionSwatch({ option }: { option: Option }) {
  if (option.type === 'preset' && option.kind)
    return <View style={swatches[option.kind]} />
  return (
    <SymbolView
      name={SYMBOLS[option.type === 'preset' ? 'none' : option.type]}
      size={18}
      tintColor={Colors.textSecondary}
    />
  )
}

const PRESETS: Option[] = [null, ...FILTER_KINDS].map((kind) => ({
  type: 'preset',
  kind,
}))

const IMPORT: Option = { type: 'import' }

const optionKey = (option: Option) => {
  if (option.type === 'lut') return option.lut.id
  if (option.type === 'import') return 'import'
  return option.kind ?? 'none'
}

const optionLabel = (option: Option) => {
  if (option.type === 'lut') return option.lut.name
  if (option.type === 'import') return strings.look.importLut
  return option.kind === null
    ? strings.filters.none
    : strings.filters.kinds[option.kind]
}

const SYMBOLS = {
  none: { ios: 'circle.slash', android: 'block', web: 'block' },
  lut: { ios: 'cube', android: 'deployed_code', web: 'deployed_code' },
  import: { ios: 'plus', android: 'add', web: 'add' },
} as const

const swatch = (from: string, to: string) => ({
  ...StyleSheet.absoluteFill,
  backgroundImage: `linear-gradient(135deg, ${from}, ${to})`,
})

const swatches = StyleSheet.create({
  mono: swatch('#EDEDED', '#2E2E2E'),
  sepia: swatch('#EAD6AE', '#5E4126'),
  vivid: swatch('#FF3D7F', '#2F6BFF'),
  warm: swatch('#FFD08A', '#D2502A'),
  cool: swatch('#A6DCFF', '#2850C8'),
  fade: swatch('#D8D2DE', '#7C7886'),
})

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
