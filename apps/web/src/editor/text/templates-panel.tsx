import {
  applyTextTemplate,
  editLinkedTexts,
  TEXT_TEMPLATES,
  type TextOverlay,
  textTemplateOf,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { OptionTile, OptionTiles } from './option-tiles'
import { useSelectedText } from './selected-text'
import { textBoxStyle, textLookStyle, textTileStyle } from './text-look'

export function TextTemplatesPanel() {
  const text = useSelectedText()
  if (!text) return null
  return <TemplateGrid text={text} />
}

export function TemplateGrid({ text }: { text: TextOverlay }) {
  return (
    <OptionTiles
      label={strings.textTemplates.title}
      value={textTemplateOf(text) ?? ''}
      onValueChange={(value) => {
        const template = TEXT_TEMPLATES.find((option) => option.id === value)
        if (!template) return
        edit((project) =>
          editLinkedTexts(project, text.id, (next, id) =>
            applyTextTemplate(next, id, template.id)
          )
        )
      }}
    >
      {TEXT_TEMPLATES.map((template) => (
        <OptionTile
          key={template.id}
          value={template.id}
          label={strings.textTemplates.names[template.id]}
        >
          <span
            className='flex h-12 w-full items-center justify-center overflow-hidden rounded-md px-1'
            style={textTileStyle}
          >
            <span
              className='truncate text-base'
              style={{
                ...textLookStyle(template),
                ...(template.background ? textBoxStyle : null),
              }}
            >
              {text.text.split('\n')[0]}
            </span>
          </span>
        </OptionTile>
      ))}
    </OptionTiles>
  )
}
