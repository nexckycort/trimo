import { styleText } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { FlatList, StyleSheet, Text, View } from 'react-native'
import { brandFontsFirst } from '@/brand/brand-kit'
import { useBrandKit } from '@/brand/brand-store'
import { Colors, Spacing } from '@/constants/theme'
import { FilterOption } from '../filters/filter-option'
import { useSelectedText, useTool } from '../tools/tool-context'
import { fontFace, TEXT_FONTS } from './fonts'

export function FontPanel() {
  const text = useSelectedText()
  const { edit } = useTool()
  const favorites = useBrandKit((kit) => kit.fonts)
  if (!text) return null
  const choose = (font: string) => {
    void Haptics.selectionAsync()
    edit((project) => styleText(project, text.id, { font }))
  }
  return (
    <View style={styles.panel}>
      <FlatList
        horizontal
        data={brandFontsFirst(TEXT_FONTS, favorites)}
        extraData={text.font}
        keyExtractor={fontKey}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={item.label}
            selected={text.font === item.id}
            onPress={() => choose(item.id)}
          >
            <Text
              style={[styles.sample, fontFace(item.id)]}
              allowFontScaling={false}
            >
              Aa
            </Text>
          </FilterOption>
        )}
      />
    </View>
  )
}

const fontKey = (font: (typeof TEXT_FONTS)[number]) => font.id

const styles = StyleSheet.create({
  panel: { paddingBottom: Spacing.md },
  options: { gap: Spacing.xs, paddingHorizontal: Spacing.lg },
  sample: { color: Colors.text, fontSize: 17 },
})
