import { Spacing } from '@trimo/theme'
import { SymbolView } from 'expo-symbols'
import { FlatList, StyleSheet, Text } from 'react-native'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuItemIcon,
  DropdownMenuItemText,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import { createStyles, useColors } from '@/theme/use-theme'
import { type LocaleOption, localeLabel } from './caption-locales'
import { useCaptions } from './captions-store'
import { DOWNLOAD } from './symbols'

export function LanguageMenu({ disabled = false }: { disabled?: boolean }) {
  const styles = useStyles()
  const colors = useColors()
  const locale = useCaptions((state) => state.locale)
  const options = useCaptions((state) => state.options)
  const running = useCaptions((state) => state.running)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        accessibilityLabel={strings.captions.language}
        disabled={disabled || running || options.length === 0}
        style={styles.trigger}
      >
        <SymbolView name={GLOBE} size={18} tintColor={colors.mutedForeground} />
        <Text numberOfLines={1} style={styles.triggerText}>
          {locale
            ? localeLabel(locale, strings.captions.languages)
            : strings.captions.language}
        </Text>
        <SymbolView
          name={CHEVRON}
          size={14}
          tintColor={colors.mutedForeground}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>{strings.captions.language}</DropdownMenuLabel>
        <FlatList
          style={styles.menuList}
          data={options}
          extraData={locale}
          keyExtractor={optionKey}
          renderItem={({ item }) => (
            <LanguageItem option={item} selected={item.tag === locale} />
          )}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LanguageItem({
  option,
  selected,
}: {
  option: LocaleOption
  selected: boolean
}) {
  const label = localeLabel(option.tag, strings.captions.languages)
  return (
    <DropdownMenuItem
      onSelect={() => useCaptions.setState({ locale: option.tag })}
    >
      {selected ? <DropdownMenuItemIcon name={CHECK} /> : null}
      {option.installed ? null : <DropdownMenuItemIcon name={DOWNLOAD} />}
      <DropdownMenuItemText>
        {option.installed
          ? label
          : `${label} · ${strings.captions.notInstalled}`}
      </DropdownMenuItemText>
    </DropdownMenuItem>
  )
}

const optionKey = (option: LocaleOption) => option.tag

const GLOBE = { ios: 'globe', android: 'language', web: 'language' } as const
const CHEVRON = {
  ios: 'chevron.down',
  android: 'expand_more',
  web: 'expand_more',
} as const
const CHECK = { ios: 'checkmark', android: 'check', web: 'check' } as const

const useStyles = createStyles((colors) => ({
  trigger: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  triggerText: {
    flex: 1,
    color: colors.foreground,
    fontSize: 15,
    fontWeight: '600',
  },
  menuList: { maxHeight: 320 },
}))
