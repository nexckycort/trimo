import {
  addLut,
  chooseClipFilter,
  chooseClipLut,
  type Clip,
  copyClipLookToAll,
  DEFAULT_LUT_INTENSITY,
  FILTER_KINDS,
  filterIntensityOf,
  setClipFilterIntensity,
  setClipLut,
} from '@trimo/core'
import { useState } from 'react'
import { toast } from 'sonner'
import AddIcon from '~icons/material-symbols/add'
import DeployedCodeIcon from '~icons/material-symbols/deployed-code'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { strings } from '@/i18n/strings'
import { pickFiles } from '@/media/import-media'
import { edit, editorStore } from '../editor-store'
import { ClipAdjustControls } from '../look/adjust-panel'
import { importLut, LUT_ACCEPT } from '../look/lut-import'
import { formatPercent } from '../tools/format'
import { LiveSlider } from '../tools/live-slider'
import { useLiveSelectedClip, useToolState } from '../tools/tool-hooks'
import { transport } from '../transport'
import { type ExtraTab, FilterPicker } from './filter-picker'
import { LookPresets } from './look-presets'

export function FilterPanel() {
  const clip = useLiveSelectedClip()
  const [tab, setTab] = useState<Tab>('filters')
  if (!clip) return null
  return (
    <div className='flex flex-col gap-4'>
      <ToggleGroup
        type='single'
        aria-label={strings.filters.title}
        value={tab}
        onValueChange={(value) => {
          const next = TABS.find((candidate) => candidate === value)
          if (next) setTab(next)
        }}
        className='w-full'
      >
        <ToggleGroupItem value='presets'>
          {strings.filters.presets}
        </ToggleGroupItem>
        <ToggleGroupItem value='filters'>
          {strings.filters.title}
        </ToggleGroupItem>
        <ToggleGroupItem value='adjust'>{strings.look.adjust}</ToggleGroupItem>
      </ToggleGroup>
      {tab === 'presets' ? <LookPresets clip={clip} /> : null}
      {tab === 'filters' ? <ClipFilters clip={clip} /> : null}
      {tab === 'adjust' ? <ClipAdjustControls clip={clip} /> : null}
    </div>
  )
}

const TABS = ['presets', 'filters', 'adjust'] as const

type Tab = (typeof TABS)[number]

function ClipFilters({ clip }: { clip: Clip }) {
  const luts = useToolState((state) => state.project.luts)
  const choose = (value: string) => {
    if (value === IMPORT_LUT) {
      void importClipLut(clip.id)
      return
    }
    const lut = luts?.[value]
    edit((project) =>
      lut
        ? chooseClipLut(project, clip.id, {
            lutId: lut.id,
            intensity: DEFAULT_LUT_INTENSITY,
          })
        : chooseClipFilter(
            project,
            clip.id,
            FILTER_KINDS.find((kind) => kind === value) ?? null
          )
    )
  }
  const lutTab: ExtraTab = {
    label: strings.filters.luts,
    items: [
      ...Object.values(luts ?? {}).map((lut) => ({
        value: lut.id,
        label: lut.name,
        icon: <DeployedCodeIcon className='text-muted-foreground' />,
      })),
      {
        value: IMPORT_LUT,
        label: strings.look.importLut,
        icon: <AddIcon className='text-muted-foreground' />,
      },
    ],
  }
  return (
    <div className='flex flex-col gap-4'>
      <FilterPicker
        selected={clip.lut ? { extra: clip.lut.lutId } : { kind: clip.filter }}
        extra={lutTab}
        onChoose={choose}
      />
      <ClipIntensity clip={clip} />
      <Button
        variant='outline'
        size='sm'
        className='self-start'
        onClick={() => edit((project) => copyClipLookToAll(project, clip.id))}
      >
        {strings.filters.applyToAll}
      </Button>
    </div>
  )
}

function ClipIntensity({ clip }: { clip: Clip }) {
  const lut = clip.lut
  if (lut)
    return (
      <LiveSlider
        label={strings.look.lutIntensity}
        value={lut.intensity}
        min={0}
        max={1}
        step={0.01}
        nudge={0.01}
        format={formatPercent}
        change={(project, intensity) =>
          setClipLut(project, clip.id, { lutId: lut.lutId, intensity })
        }
      />
    )
  if (clip.filter)
    return (
      <LiveSlider
        label={strings.filters.intensity}
        value={filterIntensityOf(clip)}
        min={0}
        max={1}
        step={0.01}
        nudge={0.01}
        format={formatPercent}
        change={(project, intensity) =>
          setClipFilterIntensity(project, clip.id, intensity)
        }
      />
    )
  return null
}

const importClipLut = async (clipId: string) => {
  transport.pause()
  const projectId = editorStore.state.history.present.id
  const file = (await pickFiles({ multiple: false, accept: LUT_ACCEPT }))[0]
  if (!file) return
  const picked = await importLut(file).catch(() => {
    toast.error(strings.webProjects.saveFailed, { id: 'save-failed' })
    return null
  })
  if (!picked) return
  if (picked._tag === 'Invalid') {
    toast.error(strings.look.invalidLut)
    return
  }
  if (editorStore.state.history.present.id !== projectId) return
  edit((project) =>
    chooseClipLut(addLut(project, picked.lut), clipId, {
      lutId: picked.lut.id,
      intensity: DEFAULT_LUT_INTENSITY,
    })
  )
}

const IMPORT_LUT = 'import-lut'
