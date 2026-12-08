import {
  FILTER_KINDS,
  setFilterSegmentIntensity,
  setFilterSegmentKind,
} from '@trimo/core'
import { OptionGrid, OptionTile } from '@/components/ui/option-grid'
import { strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { formatPercent } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedFilter } from '../tools/tool-hooks'
import { FilterSwatch } from './filter-swatch'

export function FilterSegmentPanel() {
  const filter = useLiveSelectedFilter()
  if (!filter) return null
  return (
    <div className='flex flex-col gap-4'>
      <OptionGrid
        aria-label={strings.filters.title}
        value={filter.kind}
        onValueChange={(value) => {
          const kind = FILTER_KINDS.find((candidate) => candidate === value)
          if (kind)
            edit((project) => setFilterSegmentKind(project, filter.id, kind))
        }}
      >
        {FILTER_KINDS.map((kind) => (
          <OptionTile
            key={kind}
            value={kind}
            label={strings.filters.kinds[kind]}
          >
            <FilterSwatch kind={kind} />
          </OptionTile>
        ))}
      </OptionGrid>
      <LiveSlider
        label={strings.filters.intensity}
        value={filter.intensity}
        min={0}
        max={1}
        step={0.01}
        nudge={0.01}
        format={formatPercent}
        change={(project, intensity) =>
          setFilterSegmentIntensity(project, filter.id, intensity)
        }
      />
    </div>
  )
}
