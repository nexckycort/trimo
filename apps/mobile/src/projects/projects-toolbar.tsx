import { PROJECT_SORTS, type ProjectSort } from '@trimo/core'
import { Radius, Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { use } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Button, ButtonIcon } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemText,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import { createStyles, ThemeContext, useColors } from '@/theme/use-theme'

export function ProjectsToolbar({
  query,
  onQueryChange,
  sort,
  onSortChange,
  onBack,
}: {
  query: string
  onQueryChange: (query: string) => void
  sort: ProjectSort
  onSortChange: (sort: ProjectSort) => void
  onBack: () => void
}) {
  const colors = useColors()
  const styles = useStyles()
  return (
    <View style={styles.toolbar}>
      <View style={styles.heading}>
        <Button
          variant='ghost'
          size='icon'
          accessibilityLabel={strings.common.back}
          onPress={onBack}
        >
          <ButtonIcon name={BACK} />
        </Button>
        <Text accessibilityRole='header' numberOfLines={1} style={styles.title}>
          {strings.projects.title}
        </Text>
      </View>
      <View style={styles.fields}>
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
            cursorColor={colors.tint}
            selectionColor={colors.tint}
            keyboardAppearance={use(ThemeContext)}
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
              name={{
                ios: 'slider.horizontal.3',
                android: 'tune',
                web: 'tune',
              }}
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
    </View>
  )
}

const BACK = {
  ios: 'chevron.left',
  android: 'arrow_back',
  web: 'arrow_back',
} as const

const FIELD_HEIGHT = 48

const useStyles = createStyles((colors) => ({
  toolbar: { gap: Spacing.sm, paddingBottom: Spacing.lg },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginLeft: -Spacing.md,
  },
  title: {
    flexShrink: 1,
    color: colors.foreground,
    fontSize: 24,
    fontWeight: '700',
  },
  fields: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  search: {
    flex: 1,
    minWidth: 120,
    height: FIELD_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.thumbnail,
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
    borderRadius: Radius.thumbnail,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
}))
