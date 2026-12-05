import { useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemText,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strings } from '@/i18n/strings'
import {
  savedThemePreference,
  saveThemePreference,
  THEME_PREFERENCES,
  type ThemePreference,
} from '@/theme/preference'
import { useSettingsRowStyle } from './settings-row-style'
import { SettingsRowContent } from './settings-rows'

export function ThemeRow() {
  const [preference, setPreference] = useState(savedThemePreference)
  const row = useSettingsRowStyle()
  const choose = (next: ThemePreference) => {
    setPreference(next)
    void saveThemePreference(next)
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        accessibilityLabel={`${strings.settings.theme}, ${strings.settings.themes[preference]}`}
        android_ripple={row.ripple}
        style={row.style}
      >
        <SettingsRowContent
          symbol={{
            ios: 'circle.lefthalf.filled',
            android: 'contrast',
            web: 'contrast',
          }}
          label={strings.settings.theme}
          value={strings.settings.themes[preference]}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        {THEME_PREFERENCES.map((option) => (
          <DropdownMenuRadioItem
            key={option}
            checked={option === preference}
            onSelect={() => choose(option)}
          >
            <DropdownMenuItemText>
              {strings.settings.themes[option]}
            </DropdownMenuItemText>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
