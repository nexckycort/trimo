import type { FilterKind } from '@trimo/core'

export function FilterSwatch({ kind }: { kind: FilterKind }) {
  return (
    <span
      className='absolute inset-0'
      style={{ backgroundImage: SWATCHES[kind] }}
    />
  )
}

const swatch = (from: string, to: string) =>
  `linear-gradient(135deg, ${from}, ${to})`

const SWATCHES = {
  mono: swatch('#EDEDED', '#2E2E2E'),
  sepia: swatch('#EAD6AE', '#5E4126'),
  vivid: swatch('#FF3D7F', '#2F6BFF'),
  warm: swatch('#FFD08A', '#D2502A'),
  cool: swatch('#A6DCFF', '#2850C8'),
  fade: swatch('#D8D2DE', '#7C7886'),
} satisfies Record<FilterKind, string>
