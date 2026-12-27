import { BYTES_PER_MEGABYTE, SIZE_LIMIT_PRESETS_MEGABYTES } from '@trimo/core'
import { Input } from '@/components/ui/input'
import {
  ToggleGroup,
  ToggleGroupItem,
  ToggleGroupItemText,
} from '@/components/ui/toggle-group'
import { locale, strings } from '@/i18n/strings'
import { ChoiceRow, Option } from './export-option'
import { useExportSettings } from './export-settings'
import { createFormatBytes } from './format-bytes'
import {
  DEFAULT_CUSTOM_MEGABYTES,
  parseMegabytes,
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
      : limit === null
        ? copy.sizeLimitNone
        : copy.sizeLimitHint

  const choose = (value: string) => {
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
      <ChoiceRow>
        <ToggleGroup
          type='single'
          value={choice}
          accessibilityLabel={copy.sizeLimit}
          onValueChange={choose}
        >
          <ToggleGroupItem
            value='none'
            accessibilityLabel={copy.sizeLimitOptions.none}
          >
            <ToggleGroupItemText>
              {copy.sizeLimitOptions.none}
            </ToggleGroupItemText>
          </ToggleGroupItem>
          {SIZE_LIMIT_PRESETS_MEGABYTES.map((megabytes) => (
            <ToggleGroupItem
              key={megabytes}
              value={String(megabytes)}
              accessibilityLabel={copy.sizeLimitPreset(megabytes)}
            >
              <ToggleGroupItemText>
                {copy.sizeLimitPreset(megabytes)}
              </ToggleGroupItemText>
            </ToggleGroupItem>
          ))}
          <ToggleGroupItem
            value='custom'
            accessibilityLabel={copy.sizeLimitOptions.custom}
          >
            <ToggleGroupItemText>
              {copy.sizeLimitOptions.custom}
            </ToggleGroupItemText>
          </ToggleGroupItem>
        </ToggleGroup>
      </ChoiceRow>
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
