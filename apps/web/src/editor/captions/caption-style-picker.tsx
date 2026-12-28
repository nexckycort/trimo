import { useSelector } from '@tanstack/react-store'
import {
  CAPTION_STYLE_IDS,
  captionHighlightOf,
  captionLookOf,
  captionStyleOf,
  highlightCaptions,
  restyleCaptions,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { ColorSwatches } from '../text/color-swatches'
import { OptionTile, OptionTiles } from '../text/option-tiles'
import { PanelField } from '../text/panel-field'
import { TemplateSample } from '../text/template-sample'
import { useToolState } from '../tools/tool-hooks'
import { captionsStore, chooseCaptions } from './captions-store'

export function CaptionStylePicker({ disabled }: { disabled: boolean }) {
  const chosen = useSelector(captionsStore, (state) => state.style)
  const applied = useToolState((state) => captionStyleOf(state.project))
  const highlight = useToolState((state) => captionHighlightOf(state.project))
  return (
    <>
      <PanelField label={strings.captions.style}>
        <OptionTiles
          label={strings.captions.style}
          value={applied ?? chosen}
          disabled={disabled}
          onValueChange={(value) => {
            const style = CAPTION_STYLE_IDS.find((id) => id === value)
            if (!style) return
            chooseCaptions({ style, placement: null })
            edit((project) => restyleCaptions(project, style))
          }}
        >
          {CAPTION_STYLE_IDS.map((style) => (
            <OptionTile
              key={style}
              value={style}
              label={strings.captions.styles[style]}
            >
              <TemplateSample
                look={captionLookOf(style)}
                words={strings.captions.sample}
              />
            </OptionTile>
          ))}
        </OptionTiles>
      </PanelField>
      {highlight ? (
        <PanelField label={strings.captions.highlight}>
          <ColorSwatches
            label={strings.captions.highlight}
            value={highlight}
            change={highlightCaptions}
            disabled={disabled}
          />
        </PanelField>
      ) : null}
    </>
  )
}
