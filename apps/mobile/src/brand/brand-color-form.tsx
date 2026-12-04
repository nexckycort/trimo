import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { useId, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button'
import { hexToRgb, normalizeHex } from '@/components/ui/color-math'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { hasBrandColor, MAX_BRAND_COLORS } from './brand-kit'
import { saveBrandColor, useBrandKit } from './brand-store'

export function BrandColorForm() {
  const [value, setValue] = useState('')
  const labelId = useId()
  const full = useBrandKit((kit) => kit.colors.length >= MAX_BRAND_COLORS)
  const hex = normalizeHex(value)
  const add = () => {
    if (!hex) return
    void Haptics.selectionAsync()
    saveBrandColor(hex)
    setValue('')
  }
  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <Label nativeID={labelId}>{strings.brand.hexLabel}</Label>
        <View style={styles.inputRow}>
          <View
            style={[styles.preview, hex ? { backgroundColor: hex } : null]}
          />
          <Input
            value={value}
            onChangeText={setValue}
            onSubmitEditing={add}
            submitBehavior='submit'
            returnKeyType='done'
            autoCapitalize='characters'
            autoCorrect={false}
            maxLength={7}
            placeholder={strings.brand.hexPlaceholder}
            accessibilityLabel={strings.brand.hexLabel}
            aria-labelledby={labelId}
            style={styles.input}
          />
          <Button disabled={!hex || full} onPress={add}>
            <ButtonIcon name={{ ios: 'plus', android: 'add', web: 'add' }} />
            <ButtonText>{strings.brand.addColor}</ButtonText>
          </Button>
        </View>
        {full ? (
          <Text style={styles.note}>
            {strings.brand.full(MAX_BRAND_COLORS)}
          </Text>
        ) : null}
      </View>
      <View style={styles.field}>
        <Label>{strings.brand.presets}</Label>
        <View style={styles.presets}>
          {PRESETS.map((preset) => (
            <Preset key={preset} hex={preset} disabled={full} />
          ))}
        </View>
      </View>
    </View>
  )
}

function Preset({ hex, disabled }: { hex: string; disabled: boolean }) {
  const saved = useBrandKit((kit) => hasBrandColor(kit.colors, hex))
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={hex.toUpperCase()}
      accessibilityState={{ selected: saved, disabled: disabled || saved }}
      disabled={disabled || saved}
      hitSlop={4}
      onPress={() => {
        void Haptics.selectionAsync()
        saveBrandColor(hex)
      }}
      style={[styles.preset, presetFills[hex]]}
    >
      {saved ? (
        <SymbolView
          name={{ ios: 'checkmark', android: 'check', web: 'check' }}
          size={16}
          weight='bold'
          tintColor={contrastOn(hex)}
        />
      ) : null}
    </Pressable>
  )
}

const contrastOn = (hex: string) => {
  const rgb = hexToRgb(hex)
  return 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b > 150
    ? '#000000'
    : '#ffffff'
}

const PRESETS = [
  '#ffffff',
  '#000000',
  '#1c1c1e',
  '#8e8e93',
  '#ff453a',
  '#ff9f0a',
  '#ffd60a',
  '#30d158',
  '#64d2ff',
  '#0a84ff',
  '#5e5ce6',
  '#bf5af2',
  '#ff375f',
  '#a2845e',
]

const presetFills = StyleSheet.create(
  Object.fromEntries(PRESETS.map((hex) => [hex, { backgroundColor: hex }]))
)

const styles = StyleSheet.create({
  form: { gap: Spacing.lg },
  field: { gap: Spacing.sm },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  input: { flex: 1 },
  preview: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  note: { color: Colors.textSecondary, fontSize: 13 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.md },
  preset: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
