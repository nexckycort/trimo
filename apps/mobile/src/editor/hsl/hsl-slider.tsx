import { HSL_LIMITS, type HslMix } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { ParamSlider } from '../rough-cut/param-slider'

const formatDegrees = (value: number) => {
  'worklet'
  const rounded = Math.round(value)
  return `${rounded > 0 ? '+' : ''}${rounded}°`
}

const formatPoints = (value: number) => {
  'worklet'
  const rounded = Math.round(value)
  return `${rounded > 0 ? '+' : ''}${rounded}%`
}

const FORMATS = {
  hue: formatDegrees,
  saturation: formatPoints,
  lightness: formatPoints,
}

export function HslSlider({
  channel,
  value,
  onCommit,
}: {
  channel: keyof HslMix
  value: number
  onCommit: (channel: keyof HslMix, value: number) => void
}) {
  const label = strings.hsl[channel]
  const format = FORMATS[channel]

  return (
    <ParamSlider
      label={label}
      format={format}
      value={value}
      min={-HSL_LIMITS[channel]}
      max={HSL_LIMITS[channel]}
      step={1}
      detent={0}
      origin={0}
      nudge={1}
      onValueCommit={(next) => onCommit(channel, next)}
    />
  )
}
