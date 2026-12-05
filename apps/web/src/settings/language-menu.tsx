import { LANGUAGE_NAMES, LANGUAGES } from '@trimo/i18n/web'
import TranslateIcon from '~icons/material-symbols/translate'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { language, saveLanguage, strings } from '@/i18n/strings'

export function LanguageMenu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          aria-label={`${strings.settings.language}, ${LANGUAGE_NAMES[language]}`}
        >
          <TranslateIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>
        <DropdownMenuLabel>{strings.settings.language}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={language}>
          {LANGUAGES.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              lang={option}
              onSelect={() => {
                if (option !== language) saveLanguage(option)
              }}
            >
              {LANGUAGE_NAMES[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
