import { BYTES_PER_MEGABYTE } from '@trimo/core'
import { Input } from '@/components/ui/input'
import { SteppedSlider } from '@/components/ui/stepped-slider'
import { locale, strings } from '@/i18n/strings'
import { Option } from './export-option'
import { useExportSettings } from './export-settings'
import { createFormatBytes } from './format-bytes'
import {
  DEFAULT_CUSTOM_MEGABYTES,
  parseMegabytes,
  SIZE_CHOICES,
  type SizeChoice,
  sizeChoice,
} from './size-choice'

const copy = strings.export

const formatBytes = createFormatBytes(locale)

export function SizeLimitOption() {
  const { state, actions, meta } = useExportSettings()
  const limit = state.settings.sizeLimitBytes
  const text =
    state.customSize ??
    String(
      limit === null ? DEFAULT_CUSTOM_MEGABYTES : limit / BYTES_PER_MEGABYTE
    )
  const choice = sizeChoice(limit, state.customSize !== null)
  const invalid = meta.invalidSize
  const hint = invalid
    ? copy.sizeLimitInvalid
    : meta.sizeTooSmall
      ? copy.sizeLimitTooSmall(formatBytes(meta.minimumSizeBytes))
      : copy.sizeLimitHint

  const choose = (value: SizeChoice) => {
    actions.setCustomSize(value === 'custom' ? text : null)
    if (value === 'none') return actions.prefer({ sizeLimitMegabytes: null })
    if (value === 'custom')
      return actions.prefer({
        sizeLimitMegabytes: parseMegabytes(text) ?? DEFAULT_CUSTOM_MEGABYTES,
      })
    actions.prefer({ sizeLimitMegabytes: Number(value) })
  }

  return (
    <Option
      label={copy.sizeLimit}
      hint={hint}
      tone={invalid || meta.sizeTooSmall ? 'warning' : 'muted'}
    >
      <SteppedSlider
        labels={SIZE_LABELS}
        labelLines={2}
        labelPlacement='centered'
        index={SIZE_CHOICES.indexOf(choice)}
        accessibilityLabel={copy.sizeLimit}
        onIndexCommit={(index) => {
          const next = SIZE_CHOICES[index]
          if (next && next !== choice) choose(next)
        }}
      />
      {choice === 'custom' ? (
        <Input
          testID='export-size-custom'
          accessibilityLabel={copy.sizeLimitCustom}
          placeholder={copy.sizeLimitCustom}
          keyboardType='decimal-pad'
          inputMode='decimal'
          value={text}
          aria-invalid={invalid}
          onChangeText={(next) => {
            actions.setCustomSize(next)
            const megabytes = parseMegabytes(next)
            if (megabytes !== null)
              actions.prefer({ sizeLimitMegabytes: megabytes })
          }}
        />
      ) : null}
    </Option>
  )
}

const SIZE_LABELS = SIZE_CHOICES.map((choice) =>
  choice === 'none' || choice === 'custom'
    ? copy.sizeLimitOptions[choice]
    : copy.sizeLimitPreset(Number(choice))
)
