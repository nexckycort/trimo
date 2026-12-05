import { LANGUAGE_NAMES, LANGUAGES, type Language } from '@trimo/i18n'
import * as Updates from 'expo-updates'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemText,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { saveLanguage } from '@/i18n/language'
import { language, strings } from '@/i18n/strings'
import { flushSave } from '@/lib/save-queue'
import { useSettingsRowStyle } from './settings-row-style'
import { SettingsRowContent } from './settings-rows'

export function LanguageRow() {
  const row = useSettingsRowStyle()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        accessibilityLabel={`${strings.settings.language}, ${LANGUAGE_NAMES[language]}`}
        accessibilityHint={strings.settings.languageHint}
        android_ripple={row.ripple}
        style={row.style}
      >
        <SettingsRowContent
          symbol={{ ios: 'globe', android: 'language', web: 'language' }}
          label={strings.settings.language}
          value={LANGUAGE_NAMES[language]}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        {LANGUAGES.map((option) => (
          <DropdownMenuRadioItem
            key={option}
            checked={option === language}
            onSelect={() => void choose(option)}
          >
            <DropdownMenuItemText>
              {LANGUAGE_NAMES[option]}
            </DropdownMenuItemText>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const choose = async (next: Language) => {
  if (next === language) return
  await saveLanguage(next)
  await flushSave()
  await Updates.reloadAsync()
}
