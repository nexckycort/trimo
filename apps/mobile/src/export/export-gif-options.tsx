import { GIF_FRAME_RATES, GIF_WIDTHS } from '@trimo/core'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { Option } from './export-option'
import { useExportSettings } from './export-settings'

const copy = strings.export

export function GifWidthOption() {
  const { state, actions, meta } = useExportSettings()
  return (
    <Option
      label={copy.gifWidth}
      hint={
        meta.gifTooLong ? copy.gifTooLong(meta.gifLimitSeconds) : copy.gifHint
      }
      tone={meta.gifTooLong ? 'warning' : 'muted'}
    >
      <ToggleGroup
        type='single'
        value={String(state.settings.gif.width)}
        accessibilityLabel={copy.gifWidth}
        onValueChange={(value) => {
          const gifWidth = GIF_WIDTHS.find((width) => String(width) === value)
          if (gifWidth) actions.prefer({ gifWidth })
        }}
      >
        {GIF_WIDTHS.map((width) => (
          <ToggleGroupItem
            key={width}
            value={String(width)}
            accessibilityLabel={copy.gifWidthOption(width)}
          >
            <ToggleGroupItemText>
              {copy.gifWidthOption(width)}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}

export function GifFrameRateOption() {
  const { state, actions } = useExportSettings()
  return (
    <Option label={copy.frameRate} hint=''>
      <ToggleGroup
        type='single'
        value={String(state.settings.gif.fps)}
        accessibilityLabel={copy.frameRate}
        onValueChange={(value) => {
          const gifFps = GIF_FRAME_RATES.find((fps) => String(fps) === value)
          if (gifFps) actions.prefer({ gifFps })
        }}
      >
        {GIF_FRAME_RATES.map((fps) => (
          <ToggleGroupItem
            key={fps}
            value={String(fps)}
            accessibilityLabel={copy.fps(fps)}
          >
            <ToggleGroupItemText>{copy.fps(fps)}</ToggleGroupItemText>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Option>
  )
}
