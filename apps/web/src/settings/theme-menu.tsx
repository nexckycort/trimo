import { useSelector } from '@tanstack/react-store'
import ContrastIcon from '~icons/material-symbols/contrast'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import {
  saveThemePreference,
  THEME_PREFERENCES,
  themePreference,
} from '@/theme/theme-preference'

export function ThemeMenu() {
  const preference = useSelector(themePreference)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          aria-label={`${strings.settings.theme}, ${strings.settings.themes[preference]}`}
        >
          <ContrastIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuLabel>{strings.settings.theme}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={preference}>
          {THEME_PREFERENCES.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              onSelect={() => saveThemePreference(option)}
            >
              {strings.settings.themes[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
