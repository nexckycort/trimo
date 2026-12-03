import { FILTER_KINDS, type FilterKind } from '@trimo/core'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { Colors, Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { FilterOption } from './filter-option'

export function FilterPanel({
  value,
  onChange,
  onApplyToAll,
  onDone,
}: {
  value: FilterKind | null
  onChange: (filter: FilterKind | null) => void
  onApplyToAll: () => void
  onDone: () => void
}) {
  const choose = (filter: FilterKind | null) => {
    void Haptics.selectionAsync()
    onChange(filter)
  }
  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <Text style={styles.title}>{strings.filters.title}</Text>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.filters.applyToAll}
          onPress={onApplyToAll}
          hitSlop={8}
        >
          <Text style={styles.action}>{strings.filters.applyToAll}</Text>
        </Pressable>
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={strings.filters.done}
          onPress={onDone}
          hitSlop={8}
        >
          <SymbolView
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={18}
            tintColor={Colors.text}
          />
        </Pressable>
      </View>
      <FlatList
        horizontal
        data={OPTIONS}
        extraData={value}
        keyExtractor={(option) => option ?? 'none'}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.options}
        renderItem={({ item }) => (
          <FilterOption
            label={
              item === null ? strings.filters.none : strings.filters.kinds[item]
            }
            selected={value === item}
            onPress={() => choose(item)}
          >
            {item === null ? (
              <SymbolView
                name={{ ios: 'circle.slash', android: 'block', web: 'block' }}
                size={18}
                tintColor={Colors.textSecondary}
              />
            ) : (
              <View style={swatches[item]} />
            )}
          </FilterOption>
        )}
      />
    </View>
  )
}

const OPTIONS = [null, ...FILTER_KINDS]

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
  panel: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.lg,
  },
  title: { flex: 1, color: Colors.text, fontSize: 13, fontWeight: '600' },
  action: { color: Colors.primary, fontSize: 13, fontWeight: '600' },
  options: { paddingHorizontal: Spacing.sm },
})
