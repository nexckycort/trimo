import type { TextAnimationKind, TextLoopKind } from '@trimo/core'
import BlockIcon from '~icons/material-symbols/block'
import { fontStyle } from './fonts'
import { OptionTile, OptionTiles } from './option-tiles'
import './animation-previews.css'

export type AnimationTab = 'in' | 'out' | 'loop'

export function AnimationTiles<Kind extends TextAnimationKind | TextLoopKind>({
  tab,
  label,
  kinds,
  value,
  font,
  labelOf,
  onChoose,
}: {
  tab: AnimationTab
  label: string
  kinds: readonly Kind[]
  value: Kind
  font: string
  labelOf: (kind: Kind) => string
  onChoose: (kind: Kind) => void
}) {
  return (
    <OptionTiles
      label={label}
      value={value}
      onValueChange={(next) => {
        const kind = kinds.find((option) => option === next)
        if (kind) onChoose(kind)
      }}
      className='grid-cols-4'
    >
      {kinds.map((kind) => (
        <OptionTile key={kind} value={kind} label={labelOf(kind)}>
          <span className='flex h-12 w-full items-center justify-center overflow-hidden rounded-md bg-muted text-lg'>
            {kind === 'none' ? (
              <BlockIcon aria-hidden />
            ) : (
              <Sample tab={tab} kind={kind} font={font} />
            )}
          </span>
        </OptionTile>
      ))}
    </OptionTiles>
  )
}

function Sample({
  tab,
  kind,
  font,
}: {
  tab: AnimationTab
  kind: string
  font: string
}) {
  return (
    <span
      aria-hidden
      className='text-sample'
      data-phase={tab}
      data-kind={kind}
      data-letters={kind === 'wave' ? '' : undefined}
      style={fontStyle(font)}
    >
      <span>A</span>
      <span>a</span>
    </span>
  )
}
