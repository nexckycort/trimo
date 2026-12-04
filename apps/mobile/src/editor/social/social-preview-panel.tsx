import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { FlatList, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { FilterOption } from '../filters/filter-option'
import { useToolState } from '../tools/tool-context'
import {
  SOCIAL_LAYOUTS,
  type SocialLayout,
  useSocialPreview,
} from './social-preview-store'

type Option = SocialLayout | 'off'

export function SocialPreviewPanel() {
  const layout = useSocialPreview((state) => state.layout)
  const setLayout = useSocialPreview((state) => state.setLayout)
  const selected = layout ?? 'off'
  const vertical = useToolState(
    (state) => state.project.canvas.height > state.project.canvas.width
  )
  return (
    <View>
      <FlatList
        horizontal
        data={OPTIONS}
        extraData={selected}
        keyExtractor={optionKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={strings.socialPreview.layouts[item]}
            selected={selected === item}
            onPress={() => {
              void Haptics.selectionAsync()
              setLayout(item === 'off' ? null : item)
            }}
          >
            <SymbolView
              name={item === 'off' ? OFF : PHONE}
              size={18}
              tintColor={Colors.text}
            />
          </FilterOption>
        )}
      />
      {vertical ? null : (
        <Text style={styles.hint}>{strings.socialPreview.verticalOnly}</Text>
      )}
    </View>
  )
}

const OPTIONS: readonly Option[] = ['off', ...SOCIAL_LAYOUTS]

const optionKey = (option: Option) => option

const OFF = {
  ios: 'eye.slash',
  android: 'visibility_off',
  web: 'visibility_off',
} as const

const PHONE = {
  ios: 'iphone',
  android: 'smartphone',
  web: 'smartphone',
} as const

const styles = StyleSheet.create({
  hint: {
    color: Colors.textSecondary,
    fontSize: 13,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  options: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
})
