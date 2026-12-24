import { styleLinkedTexts } from '@trimo/core'
import { edit } from '../editor-store'
import { FontList } from './font-list'
import { withFont } from './my-fonts-store'
import { useSelectedText } from './selected-text'

export function FontPanel() {
  const text = useSelectedText()
  if (!text) return null
  return (
    <FontList
      selected={text.font}
      sample={text.text}
      onChoose={(font) =>
        edit((project) =>
          styleLinkedTexts(withFont(project, font), text.id, { font })
        )
      }
    />
  )
}
