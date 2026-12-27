import { getRouteApi, Link, useNavigate } from '@tanstack/react-router'
import { useSelector } from '@tanstack/react-store'
import {
  formatSlotDuration,
  pickFits,
  projectFromTemplate,
  type Template,
  templateSlots,
} from '@trimo/core'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import CloseIcon from '~icons/material-symbols/close'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import {
  fillStore,
  reservePicks,
  pickVisualMedia,
  replacePicks,
} from './fill-store'
import { SlotFrame } from './slot-frame'
import { saveFromTemplate } from './template-storage'
import { markProjectFromTemplate } from './templates-store'

const route = getRouteApi('/template/$templateId')

export function FillTemplatePage() {
  const loaded = route.useLoaderData()
  if (loaded._tag === 'Ok') return <FillTemplate template={loaded.template} />
  return (
    <div className='flex h-dvh flex-col'>
      <FillHeader />
      <p
        role='alert'
        className='m-auto max-w-sm text-center text-muted-foreground'
      >
        {FAILURES[loaded._tag]}
      </p>
    </div>
  )
}

function FillHeader({ children }: { children?: ReactNode }) {
  return (
    <header className='flex h-12 shrink-0 items-center gap-2 border-b px-2'>
      <Link
        to='/'
        aria-label={strings.common.close}
        className={buttonVariants({ variant: 'ghost', size: 'icon' })}
      >
        <CloseIcon />
      </Link>
      {children}
    </header>
  )
}

const FAILURES = {
  Missing: strings.templates.missing,
  Corrupt: strings.templates.corrupt,
  FromNewerVersion: strings.templates.fromNewerVersion,
}

function FillTemplate({ template }: { template: Template }) {
  const navigate = useNavigate()
  const source = template.project
  const slots = templateSlots(source)
  const picks = useSelector(fillStore, (state) => state.picks)
  const [selected, setSelected] = useState(0)
  const [creating, setCreating] = useState(false)
  const fits = pickFits(source, picks)
  const tooShort = slots[fits.indexOf(false)]

  const frameOf = (index: number) => {
    const pick = picks[index]
    const clip = source.clips[index]
    return pick
      ? { asset: pick, atUs: 0 }
      : { asset: clip && source.assets[clip.assetId], atUs: clip?.inUs ?? 0 }
  }
  const shown = frameOf(selected)

  const selectAll = async () => {
    const assets = await pickVisualMedia(slots.length)
    if (assets.length === 0) return
    replacePicks(slots.map((_, index) => assets[index]))
    setSelected(0)
  }

  const pickSlot = async (index: number) => {
    setSelected(index)
    const [asset] = await pickVisualMedia(1)
    if (!asset) return
    const current = fillStore.state.picks
    replacePicks(slots.map((_, at) => (at === index ? asset : current[at])))
  }

  const start = async () => {
    const project = projectFromTemplate(template, picks, {
      id: crypto.randomUUID(),
      name: template.name,
      now: Date.now(),
    })
    if (!project) return
    setCreating(true)
    const finish = reservePicks()
    const saved = await saveFromTemplate(project, template.id).then(
      () => true,
      () => false
    )
    const current = finish(saved)
    if (!saved) {
      setCreating(false)
      toast.error(strings.webTemplates.createFailed)
      return
    }
    markProjectFromTemplate(project.id)
    if (!current) return
    await navigate({
      to: '/template-editor/$projectId',
      params: { projectId: project.id },
    })
  }

  return (
    <div className='flex h-dvh flex-col'>
      <FillHeader>
        <h1 className='truncate text-sm font-medium'>{template.name}</h1>
        <div className='ml-auto flex items-center gap-2 pr-2'>
          <Button
            variant='secondary'
            disabled={creating}
            onClick={() => void selectAll()}
          >
            {strings.templates.select(slots.length)}
          </Button>
          <Button
            disabled={tooShort !== undefined || creating}
            onClick={() => void start()}
          >
            {strings.templates.next}
          </Button>
        </div>
      </FillHeader>
      <main className='flex min-h-0 flex-1 flex-col items-center gap-4 p-6'>
        <p
          role={tooShort ? 'alert' : undefined}
          className={cn(
            'text-center text-sm text-muted-foreground',
            tooShort && 'text-destructive'
          )}
        >
          {tooShort
            ? strings.templates.tooShort(
                formatSlotDuration(tooShort.durationUs)
              )
            : strings.templates.pickHint}
        </p>
        <ul
          aria-label={strings.webTemplates.slotsLabel}
          className='flex max-w-full gap-3 overflow-x-auto p-1'
        >
          {slots.map((slot, index) => {
            const frame = frameOf(index)
            return (
              <li key={slot.clipId}>
                <button
                  type='button'
                  disabled={creating}
                  aria-label={strings.webTemplates.pickSlot(
                    index + 1,
                    formatSlotDuration(slot.durationUs)
                  )}
                  aria-current={index === selected ? 'true' : undefined}
                  aria-invalid={fits[index] ? undefined : true}
                  onClick={() => void pickSlot(index)}
                  className={cn(
                    'relative flex h-20 w-32 items-center justify-center overflow-hidden rounded-lg border-2 border-transparent bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    index === selected && 'border-tint',
                    !fits[index] && 'border-destructive'
                  )}
                >
                  <SlotFrame asset={frame.asset} atUs={frame.atUs} />
                  <span className='absolute bottom-1 left-1 rounded bg-media-scrim px-1 text-xs text-media-foreground tabular-nums'>
                    {`${index + 1} · ${formatSlotDuration(slot.durationUs)}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <div className='flex min-h-0 w-full flex-1 items-center justify-center'>
          <div
            className='flex h-full max-w-full items-center justify-center overflow-hidden rounded-xl bg-muted'
            style={{
              aspectRatio: `${source.canvas.width} / ${source.canvas.height}`,
            }}
          >
            <SlotFrame
              asset={shown.asset}
              atUs={shown.atUs}
              size={{
                width: 640,
                height: Math.round(
                  (640 * source.canvas.height) / source.canvas.width
                ),
              }}
            />
          </div>
        </div>
      </main>
    </div>
  )
}
