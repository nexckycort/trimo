import { SymbolView } from 'expo-symbols'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemText,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Spacing } from '@/constants/theme'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { PROJECT_SORTS, type ProjectSort } from './project-list'

export function ProjectsToolbar({
  query,
  onQueryChange,
  sort,
  onSortChange,
}: {
  query: string
  onQueryChange: (query: string) => void
  sort: ProjectSort
  onSortChange: (sort: ProjectSort) => void
}) {
  const colors = useColors()
  const styles = useStyles()
  return (
    <View style={styles.toolbar}>
      <Text accessibilityRole='header' numberOfLines={1} style={styles.title}>
        {strings.projects.title}
      </Text>
      <View style={styles.search}>
        <SymbolView
          name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
          size={20}
          tintColor={colors.mutedForeground}
        />
        <TextInput
          value={query}
          onChangeText={onQueryChange}
          placeholder={strings.projects.search}
          placeholderTextColor={colors.mutedForeground}
          accessibilityLabel={strings.projects.searchLabel}
          cursorColor={colors.primary}
          selectionColor={colors.primary}
          keyboardAppearance='dark'
          returnKeyType='search'
          autoCorrect={false}
          style={styles.input}
        />
        {query ? (
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={strings.projects.clearSearch}
            hitSlop={Spacing.sm}
            onPress={() => onQueryChange('')}
          >
            <SymbolView
              name={{
                ios: 'xmark.circle.fill',
                android: 'cancel',
                web: 'cancel',
              }}
              size={18}
              tintColor={colors.mutedForeground}
            />
          </Pressable>
        ) : null}
      </View>
      <DropdownMenu>
        <DropdownMenuTrigger
          accessibilityLabel={strings.projects.sort}
          android_ripple={{
            color: colors.border,
            borderless: true,
            radius: 24,
          }}
          style={styles.sort}
        >
          <SymbolView
            name={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }}
            size={22}
            tintColor={colors.foreground}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          {PROJECT_SORTS.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              checked={option === sort}
              onSelect={() => onSortChange(option)}
            >
              <DropdownMenuItemText>
                {strings.projects.sortBy[option]}
              </DropdownMenuItemText>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </View>
  )
}

const FIELD_HEIGHT = 48

const useStyles = createStyles((colors) => ({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  title: {
    flexShrink: 1,
    color: colors.foreground,
    fontSize: 28,
    fontWeight: '800',
    marginRight: Spacing.xs,
  },
  search: {
    flex: 1,
    minWidth: 120,
    height: FIELD_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  input: {
    flex: 1,
    height: FIELD_HEIGHT,
    padding: 0,
    color: colors.foreground,
    fontSize: 16,
  },
  sort: {
    width: FIELD_HEIGHT,
    height: FIELD_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
}))
