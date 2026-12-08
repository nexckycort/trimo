import { FILTER_CATEGORIES, type FilterKind } from '@trimo/core'
import { Spacing } from '@trimo/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { type ReactNode, useState } from 'react'
import {
  FlatList,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from 'react-native'
import { Input } from '@/components/ui/input'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { toggleFavorite, useFavoriteFilters } from './favorite-filters-store'
import { FilterCard } from './filter-card'
import { CARD_GAP, fitFilterCards } from './filter-card-size'
import { FilterSwatch } from './filter-swatch'
import {
  emptyFilterTab,
  type FilterChoice,
  type FilterTab,
  filterTabKinds,
  initialFilterTab,
} from './filter-tabs'

export type ExtraTab = {
  label: string
  items: readonly ExtraItem[]
}

export type ExtraItem = {
  key: string
  label: string
  icon: ReactNode
  onPress: () => void
}

export function FilterPicker({
  selected,
  allowNone,
  extra,
  onChoose,
}: {
  selected: FilterChoice
  allowNone: boolean
  extra?: ExtraTab
  onChoose: (kind: FilterKind | null) => void
}) {
  const styles = useStyles()
  const favorites = useFavoriteFilters((state) => state.favorites)
  const [tab, setTab] = useState(() => initialFilterTab(selected))
  const [query, setQuery] = useState('')
  const { width } = useWindowDimensions()
  const [room, setRoom] = useState(0)
  const fit = fitFilterCards(width, room)
  const choose = (kind: FilterKind | null) => {
    void Haptics.selectionAsync()
    onChoose(kind)
  }
  const kinds = filterTabKinds(tab, favorites, { query, nameOf })
  const empty = emptyFilterTab(tab, kinds, query)
  const cards: Card[] =
    tab === 'extra'
      ? (extra?.items ?? []).map((item) => ({ type: 'extra', item }))
      : empty
        ? []
        : [
            ...(allowNone && !(tab === 'search' && query) ? [NONE] : []),
            ...kinds.map((kind): Card => ({ type: 'kind', kind })),
          ]
  return (
    <View style={styles.picker}>
      <Tabs tab={tab} extra={extra} onChange={setTab} />
      {tab === 'search' ? (
        <Input
          testID='filter-search'
          accessibilityLabel={strings.filters.search}
          placeholder={strings.filters.search}
          value={query}
          onChangeText={setQuery}
          autoFocus
          autoCorrect={false}
          returnKeyType='search'
          style={styles.search}
        />
      ) : null}
      <View
        style={[styles.cards, { height: fit.height }]}
        onLayout={(event) => setRoom(event.nativeEvent.layout.height)}
      >
        {empty ? <Text style={styles.empty}>{EMPTY_HINTS[empty]}</Text> : null}
        <FlatList
          key={`${tab}-${fit.columns}`}
          style={[styles.list, { height: fit.visible }]}
          data={cards}
          numColumns={fit.columns}
          extraData={[selected, favorites]}
          keyExtractor={cardKey}
          keyboardShouldPersistTaps='handled'
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.row}
          renderItem={({ item }) =>
            item.type === 'extra' ? (
              <FilterCard
                label={item.item.label}
                size={fit.size}
                selected={
                  'extra' in selected && item.item.key === selected.extra
                }
                onPress={item.item.onPress}
              >
                {item.item.icon}
              </FilterCard>
            ) : (
              <KindCard
                kind={item.kind}
                size={fit.size}
                selected={'kind' in selected && selected.kind === item.kind}
                favorite={item.kind !== null && favorites.includes(item.kind)}
                onPress={() => choose(item.kind)}
              />
            )
          }
        />
      </View>
    </View>
  )
}

function KindCard({
  kind,
  size,
  selected,
  favorite,
  onPress,
}: {
  kind: FilterKind | null
  size: number
  selected: boolean
  favorite: boolean
  onPress: () => void
}) {
  const colors = useColors()
  if (kind === null)
    return (
      <FilterCard
        label={strings.filters.none}
        size={size}
        selected={selected}
        testID='filter-none'
        onPress={onPress}
      >
        <SymbolView
          name={NONE_SYMBOL}
          size={22}
          tintColor={colors.mutedForeground}
        />
      </FilterCard>
    )
  return (
    <FilterCard
      label={strings.filters.kinds[kind]}
      size={size}
      selected={selected}
      favorite={favorite}
      testID={`filter-${kind}`}
      onToggleFavorite={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        toggleFavorite(kind)
      }}
      onPress={onPress}
    >
      <FilterSwatch kind={kind} />
    </FilterCard>
  )
}

function Tabs({
  tab,
  extra,
  onChange,
}: {
  tab: FilterTab
  extra: ExtraTab | undefined
  onChange: (tab: FilterTab) => void
}) {
  const styles = useStyles()
  const colors = useColors()
  const tabs: TabItem[] = [
    { id: 'search', label: strings.filters.search, symbol: SEARCH },
    { id: 'favorites', label: strings.filters.favorites, symbol: BOOKMARK },
    ...FILTER_CATEGORIES.map((category) => ({
      id: category.id,
      label: strings.filters.categories[category.id],
    })),
    ...(extra ? [{ id: 'extra' as const, label: extra.label }] : []),
  ]
  return (
    <FlatList
      horizontal
      data={tabs}
      extraData={tab}
      keyExtractor={tabKey}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps='handled'
      style={styles.tabList}
      contentContainerStyle={styles.tabs}
      renderItem={({ item }) => {
        const active = item.id === tab
        return (
          <Pressable
            accessibilityRole='tab'
            accessibilityLabel={item.label}
            accessibilityState={{ selected: active }}
            testID={`filter-tab-${item.id}`}
            onPress={() => onChange(item.id)}
            style={[styles.tab, active && styles.activeTab]}
          >
            {item.symbol ? (
              <SymbolView
                name={item.symbol}
                size={18}
                tintColor={active ? colors.foreground : colors.mutedForeground}
              />
            ) : (
              <Text style={[styles.tabLabel, active && styles.activeLabel]}>
                {item.label}
              </Text>
            )}
          </Pressable>
        )
      }}
    />
  )
}

type TabItem = { id: FilterTab; label: string; symbol?: Symbol }

const tabKey = (item: TabItem) => item.id

type Card =
  | { type: 'kind'; kind: FilterKind | null }
  | { type: 'extra'; item: ExtraItem }

const NONE: Card = { type: 'kind', kind: null }

const cardKey = (card: Card) =>
  card.type === 'extra' ? `extra-${card.item.key}` : (card.kind ?? 'none')

const nameOf = (kind: FilterKind) => strings.filters.kinds[kind]

const EMPTY_HINTS = {
  noFavorites: strings.filters.favoritesEmpty,
  noResults: strings.filters.noResults,
}

type Symbol = typeof SEARCH | typeof BOOKMARK

const SEARCH = {
  ios: 'magnifyingglass',
  android: 'search',
  web: 'search',
} as const

const BOOKMARK = {
  ios: 'bookmark',
  android: 'bookmark_border',
  web: 'bookmark_border',
} as const

const NONE_SYMBOL = {
  ios: 'circle.slash',
  android: 'block',
  web: 'block',
} as const

const useStyles = createStyles((colors) => ({
  picker: { flexShrink: 1, gap: Spacing.sm },
  cards: { flexShrink: 1 },
  list: { flexGrow: 0 },
  tabList: { flexGrow: 0, flexShrink: 0 },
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
  activeTab: { backgroundColor: colors.muted },
  tabLabel: { color: colors.mutedForeground, fontSize: 13, fontWeight: '600' },
  activeLabel: { color: colors.foreground },
  search: { marginHorizontal: Spacing.sm },
  grid: { paddingHorizontal: Spacing.sm, gap: CARD_GAP },
  row: { gap: CARD_GAP },
  empty: {
    position: 'absolute',
    top: Spacing.xl,
    left: Spacing.lg,
    right: Spacing.lg,
    textAlign: 'center',
    color: colors.mutedForeground,
    fontSize: 13,
  },
}))
