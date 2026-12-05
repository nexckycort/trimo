import * as Updates from 'expo-updates'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItemText,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  LANGUAGE_NAMES,
  LANGUAGES,
  type Language,
  saveLanguage,
} from '@/i18n/language'
import { language, strings } from '@/i18n/strings'
import { flushSave } from '@/lib/save-queue'
import { SETTINGS_RIPPLE, settingsRowStyle } from './settings-row-style'
import { SettingsRowContent } from './settings-rows'

export function LanguageRow() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        accessibilityLabel={`${strings.settings.language}, ${LANGUAGE_NAMES[language]}`}
        accessibilityHint={strings.settings.languageHint}
        android_ripple={SETTINGS_RIPPLE}
        style={settingsRowStyle}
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
