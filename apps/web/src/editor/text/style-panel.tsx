import {
  DEFAULT_TEXT_BOX,
  isDecoration,
  resizeLinkedTexts,
  steadyTextSize,
  styleLinkedTexts,
  type TextAlign,
  type TextOverlay,
  type TextStyle,
} from '@trimo/core'
import type { ComponentType, SVGProps } from 'react'
import BorderColorIcon from '~icons/material-symbols/border-color-outline'
import FormatAlignCenterIcon from '~icons/material-symbols/format-align-center'
import FormatAlignLeftIcon from '~icons/material-symbols/format-align-left'
import FormatAlignRightIcon from '~icons/material-symbols/format-align-right'
import RectangleIcon from '~icons/material-symbols/rectangle-outline'
import ShadowIcon from '~icons/material-symbols/shadow-outline'
import ViewAgendaIcon from '~icons/material-symbols/view-agenda-outline'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { rememberCaptionPlacement } from '../captions/captions-store'
import { edit } from '../editor-store'
import { playheadUs } from '../transport'
import { ColorSwatches } from './color-swatches'
import { PanelField } from './panel-field'
import { useLiveSelectedText } from './selected-text'
import { contrastStroke } from './text-colors'

const SIZES = [
  { key: 'small', value: 0.045 },
  { key: 'medium', value: 0.06 },
  { key: 'large', value: 0.09 },
] as const

const ALIGNS = [
  { key: 'left', icon: FormatAlignLeftIcon },
  { key: 'center', icon: FormatAlignCenterIcon },
  { key: 'right', icon: FormatAlignRightIcon },
] as const satisfies readonly { key: TextAlign; icon: unknown }[]

const STROKE_WIDTH = 0.12

export function TextStylePanel() {
  const text = useLiveSelectedText()
  if (!text) return null
  const restyle = (style: TextStyle) =>
    edit((project) => styleLinkedTexts(project, text.id, style))
  const shown = steadyTextSize(text)
  const size = SIZES.find((candidate) => candidate.value === shown)
  const hasWords = !isDecoration(text)
  return (
    <div className='flex flex-col gap-4'>
      <PanelField label={strings.webText.color}>
        <ColorSwatches
          label={strings.webText.color}
          value={text.color}
          change={(project, color) =>
            styleLinkedTexts(project, text.id, { color })
          }
        />
      </PanelField>
      {hasWords ? (
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <ToggleGroup
            type='single'
            aria-label={strings.text.size}
            value={size?.key ?? ''}
            onValueChange={(key) => {
              const next = SIZES.find((candidate) => candidate.key === key)
              if (next) resize(text, next.value)
            }}
          >
            {SIZES.map((option) => (
              <ToggleGroupItem
                key={option.key}
                value={option.key}
                aria-label={strings.text.sizes[option.key].label}
              >
                {strings.text.sizes[option.key].short}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            type='single'
            aria-label={strings.textStyle.align}
            value={text.align}
            onValueChange={(key) => {
              const align = ALIGNS.find((option) => option.key === key)?.key
              if (align) restyle({ align })
            }}
          >
            {ALIGNS.map((option) => (
              <ToggleGroupItem
                key={option.key}
                value={option.key}
                aria-label={strings.textStyle.aligns[option.key]}
              >
                <option.icon aria-hidden />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null}
      <div className='flex flex-wrap gap-2'>
        {hasWords ? (
          <StyleToggle
            label={strings.text.background}
            icon={RectangleIcon}
            pressed={text.background}
            onPressedChange={(background) => restyle({ background, box: null })}
          />
        ) : null}
        {text.background ? (
          <StyleToggle
            label={strings.text.boxLines}
            icon={ViewAgendaIcon}
            pressed={text.box?.lines ?? false}
            onPressedChange={(lines) =>
              restyle({ box: { ...(text.box ?? DEFAULT_TEXT_BOX), lines } })
            }
          />
        ) : null}
        <StyleToggle
          label={strings.textStyle.stroke}
          icon={BorderColorIcon}
          pressed={text.stroke !== null}
          onPressedChange={(on) =>
            restyle({
              stroke: on
                ? { color: contrastStroke(text.color), width: STROKE_WIDTH }
                : null,
            })
          }
        />
        <StyleToggle
          label={strings.textStyle.shadow}
          icon={ShadowIcon}
          pressed={text.shadow}
          onPressedChange={(shadow) => restyle({ shadow })}
        />
      </div>
      {text.background ? (
        <PanelField label={strings.text.boxColor}>
          <ColorSwatches
            label={strings.text.boxColor}
            value={text.box?.color}
            change={(project, color) =>
              styleLinkedTexts(project, text.id, {
                box: { ...(text.box ?? DEFAULT_TEXT_BOX), color },
              })
            }
          />
        </PanelField>
      ) : null}
      {text.stroke ? (
        <PanelField label={strings.webText.strokeColor}>
          <ColorSwatches
            label={strings.webText.strokeColor}
            value={text.stroke.color}
            change={(project, color) =>
              styleLinkedTexts(project, text.id, {
                stroke: { color, width: text.stroke?.width ?? STROKE_WIDTH },
              })
            }
          />
        </PanelField>
      ) : null}
    </div>
  )
}

const resize = (text: TextOverlay, size: number) => {
  const timeUs = playheadUs()
  edit((project) => resizeLinkedTexts(project, text.id, timeUs, size))
  rememberCaptionPlacement(text.id)
}

function StyleToggle({
  label,
  icon: Icon,
  pressed,
  onPressedChange,
}: {
  label: string
  icon: ComponentType<SVGProps<SVGSVGElement>>
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
}) {
  return (
    <Button
      variant={pressed ? 'secondary' : 'outline'}
      size='sm'
      aria-pressed={pressed}
      onClick={() => onPressedChange(!pressed)}
      className='aria-pressed:border-tint'
    >
      <Icon aria-hidden />
      {label}
    </Button>
  )
}
