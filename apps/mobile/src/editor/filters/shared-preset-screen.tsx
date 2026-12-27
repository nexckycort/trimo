import { decodeSharedPreset, uniquePresetName } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import { randomUUID } from 'expo-crypto'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button, ButtonText } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { FilterSwatch } from './filter-swatch'
import { saveLookPreset, useLookPresets } from './look-presets-store'

export function SharedPresetScreen() {
  const styles = useStyles()
  const colors = useColors()
  const router = useRouter()
  const params = useLocalSearchParams<{ d?: string }>()
  const presets = useLookPresets((state) => state.presets)
  const [added, setAdded] = useState<string | null>(null)
  const decoded = decodeSharedPreset(params.d ?? '')
  const close = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }
  if (decoded._tag !== 'Ok')
    return (
      <SafeAreaView style={styles.sheet} edges={['bottom']}>
        <Text style={styles.title}>{strings.filters.importPresetTitle}</Text>
        <View style={styles.body}>
          <View style={styles.center}>
            <SymbolView
              name={WARNING}
              size={40}
              tintColor={colors.destructive}
            />
            <Text style={styles.message}>
              {decoded._tag === 'FromNewerVersion'
                ? strings.filters.presetLinkNewer
                : strings.filters.presetLinkInvalid}
            </Text>
          </View>
          <Button onPress={close}>
            <ButtonText>{strings.common.close}</ButtonText>
          </Button>
        </View>
      </SafeAreaView>
    )
  const preset = decoded.preset
  return (
    <SafeAreaView style={styles.sheet} edges={['bottom']}>
      <Text style={styles.title}>{strings.filters.importPresetTitle}</Text>
      <View style={styles.body}>
        <View style={styles.center}>
          <View style={styles.swatch}>
            {preset.filter ? (
              <FilterSwatch kind={preset.filter} />
            ) : (
              <SymbolView
                name={TUNE}
                size={28}
                tintColor={colors.mutedForeground}
              />
            )}
          </View>
          <Text style={styles.message} testID='shared-preset-message'>
            {added === null
              ? strings.filters.importPresetBody(preset.name)
              : strings.filters.presetImported(added)}
          </Text>
        </View>
        {added === null ? (
          <View style={styles.actions}>
            <Button
              testID='shared-preset-add'
              onPress={() => {
                const name = uniquePresetName(presets, preset.name)
                void saveLookPreset({ ...preset, id: randomUUID(), name }).then(
                  (saved) => {
                    if (saved) setAdded(name)
                  }
                )
              }}
            >
              <ButtonText>{strings.filters.importPreset}</ButtonText>
            </Button>
            <Button variant='outline' onPress={close}>
              <ButtonText>{strings.common.cancel}</ButtonText>
            </Button>
          </View>
        ) : (
          <Button testID='shared-preset-done' onPress={close}>
            <ButtonText>{strings.common.done}</ButtonText>
          </Button>
        )}
      </View>
    </SafeAreaView>
  )
}

const WARNING = {
  ios: 'exclamationmark.triangle.fill',
  android: 'error',
  web: 'error',
} as const

const TUNE = {
  ios: 'slider.horizontal.3',
  android: 'tune',
  web: 'tune',
} as const

const SWATCH = 72

const useStyles = createStyles((colors) => ({
  sheet: { backgroundColor: colors.background },
  title: {
    color: colors.foreground,
    fontSize: 20,
    fontWeight: '700',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  center: { alignItems: 'center', gap: Spacing.md },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: 12,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  message: { color: colors.foreground, fontSize: 16, textAlign: 'center' },
  actions: { gap: Spacing.sm },
}))
