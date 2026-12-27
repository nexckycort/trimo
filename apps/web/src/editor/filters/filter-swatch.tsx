import type { FilterKind } from '@trimo/core'
import { FILTER_GRADIENTS } from '@trimo/theme'

export function FilterSwatch({ kind }: { kind: FilterKind }) {
  const [from, to] = FILTER_GRADIENTS[kind]
  return (
    <span
      className='absolute inset-0'
      style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
    />
  )
}
