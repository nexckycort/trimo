import {
  addLut,
  chooseClipFilter,
  chooseClipLut,
  type Clip,
  copyClipLookToAll,
  DEFAULT_LUT_INTENSITY,
  filterIntensityOf,
  setClipFilterIntensity,
  setClipLut,
} from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { Button, ButtonText } from '@/components/ui/button'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TabsTriggerText,
} from '@/components/ui/tabs'
import { strings } from '@/i18n/strings'
import { useColors } from '@/theme/use-theme'
import { ClipAdjustControls } from '../look/adjust-panel'
import { IntensitySlider } from '../look/intensity-slider'
import { pickLut } from '../look/lut-import'
import { useSelectedClip, useTool, useToolState } from '../tools/tool-context'
import { type ExtraItem, type ExtraTab, FilterPicker } from './filter-picker'
import { LookPresets } from './look-presets'

export function FilterPanel() {
  const clip = useSelectedClip()
  const [section, setSection] = useState('filters')
  if (!clip) return null
  return (
    <View style={styles.panel}>
      <Tabs value={section} onValueChange={setSection}>
        <TabsList>
          <TabsTrigger value='presets'>
            <TabsTriggerText>{strings.filters.presets}</TabsTriggerText>
          </TabsTrigger>
          <TabsTrigger value='filters'>
            <TabsTriggerText>{strings.filters.title}</TabsTriggerText>
          </TabsTrigger>
          <TabsTrigger value='adjust'>
            <TabsTriggerText>{strings.look.adjust}</TabsTriggerText>
          </TabsTrigger>
        </TabsList>
        <TabsContent value='presets'>
          <LookPresets clip={clip} />
        </TabsContent>
        <TabsContent value='filters'>
          <ClipFilters clip={clip} />
        </TabsContent>
        <TabsContent value='adjust'>
          <ClipAdjustControls clip={clip} />
        </TabsContent>
      </Tabs>
    </View>
  )
}

function ClipFilters({ clip }: { clip: Clip }) {
  const luts = useToolState((state) => state.project.luts)
  const { edit, pause } = useTool()
  const colors = useColors()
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
  const lutTab: ExtraTab = {
    label: strings.filters.luts,
    items: [
      ...Object.values(luts ?? {}).map((lut): ExtraItem => ({
        key: lut.id,
        label: lut.name,
        icon: (
          <SymbolView name={LUT} size={22} tintColor={colors.mutedForeground} />
        ),
        onPress: () => {
          void Haptics.selectionAsync()
          edit((project) =>
            chooseClipLut(project, clip.id, {
              lutId: lut.id,
              intensity: DEFAULT_LUT_INTENSITY,
            })
          )
        },
      })),
      {
        key: 'import',
        label: strings.look.importLut,
        icon: (
          <SymbolView
            name={IMPORT}
            size={22}
            tintColor={colors.mutedForeground}
          />
        ),
        onPress: () => void importLut(clip),
      },
    ],
  }
  return (
    <View style={styles.filters}>
      <FilterPicker
        selected={clip.lut ? { extra: clip.lut.lutId } : { kind: clip.filter }}
        allowNone
        extra={lutTab}
        onChoose={(kind) =>
          edit((project) => chooseClipFilter(project, clip.id, kind))
        }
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

const LUT = {
  ios: 'cube',
  android: 'deployed_code',
  web: 'deployed_code',
} as const
const IMPORT = { ios: 'plus', android: 'add', web: 'add' } as const

const styles = StyleSheet.create({
  panel: { flexShrink: 1, gap: Spacing.sm },
  filters: { flexShrink: 1, gap: Spacing.sm, paddingBottom: Spacing.md },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  spacer: { flex: 1 },
})
