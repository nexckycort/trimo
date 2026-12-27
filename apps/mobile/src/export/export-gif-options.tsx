import { GIF_FRAME_RATES, GIF_WIDTHS } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { ChoiceToggle, Option } from './export-option'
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
      <ChoiceToggle
        label={copy.gifWidth}
        value={state.settings.gif.width}
        options={GIF_WIDTHS}
        textOf={copy.gifWidthOption}
        onChange={(gifWidth) => actions.prefer({ gifWidth })}
      />
    </Option>
  )
}

export function GifFrameRateOption() {
  const { state, actions } = useExportSettings()
  return (
    <Option label={copy.frameRate} hint=''>
      <ChoiceToggle
        label={copy.frameRate}
        value={state.settings.gif.fps}
        options={GIF_FRAME_RATES}
        textOf={copy.fps}
        onChange={(gifFps) => actions.prefer({ gifFps })}
      />
    </Option>
  )
}
