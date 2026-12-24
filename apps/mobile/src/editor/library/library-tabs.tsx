import { Spacing } from '@trimo/theme'
import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { FlatList, Pressable, Text } from 'react-native'
import { createStyles, useColors } from '@/theme/use-theme'

export type LibraryTab<Id extends string> = {
  id: Id
  label: string
  symbol?: SymbolViewProps['name']
}

export function LibraryTabs<Id extends string>({
  tab,
  tabs,
  testID,
  onChange,
}: {
  tab: Id
  tabs: readonly LibraryTab<Id>[]
  testID: string
  onChange: (tab: Id) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  return (
    <FlatList
      horizontal
      data={tabs}
      extraData={tab}
      keyExtractor={tabKey}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps='handled'
      style={styles.list}
      contentContainerStyle={styles.tabs}
      renderItem={({ item }) => {
        const active = item.id === tab
        return (
          <Pressable
            accessibilityRole='tab'
            accessibilityLabel={item.label}
            accessibilityState={{ selected: active }}
            testID={`${testID}-${item.id}`}
            onPress={() => onChange(item.id)}
            style={[styles.tab, active && styles.active]}
          >
            {item.symbol ? (
              <SymbolView
                name={item.symbol}
                size={18}
                tintColor={active ? colors.foreground : colors.mutedForeground}
              />
            ) : (
              <Text style={[styles.label, active && styles.activeLabel]}>
                {item.label}
              </Text>
            )}
          </Pressable>
        )
      }}
    />
  )
}

const tabKey = (item: LibraryTab<string>) => item.id

const useStyles = createStyles((colors) => ({
  list: { flexGrow: 0, flexShrink: 0 },
  tabs: {
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
  },
  tab: {
    minHeight: 32,
    minWidth: 40,
    paddingHorizontal: Spacing.md,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { backgroundColor: colors.muted },
  label: { color: colors.mutedForeground, fontSize: 13, fontWeight: '600' },
  activeLabel: { color: colors.foreground },
}))
