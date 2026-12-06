import { styleLinkedTexts } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { fontStyle, TEXT_FONTS } from './fonts'
import { OptionTile, OptionTiles } from './option-tiles'
import { useSelectedText } from './selected-text'

export function FontPanel() {
  const text = useSelectedText()
  if (!text) return null
  return (
    <OptionTiles
      label={strings.textStyle.font}
      value={text.font}
      onValueChange={(font) =>
        edit((project) => styleLinkedTexts(project, text.id, { font }))
      }
    >
      {TEXT_FONTS.map((font) => (
        <OptionTile key={font.id} value={font.id} label={font.label}>
          <span
            className='flex h-12 w-full items-center justify-center rounded-md bg-muted text-xl'
            style={fontStyle(font.id)}
          >
            Aa
          </span>
        </OptionTile>
      ))}
    </OptionTiles>
  )
}
