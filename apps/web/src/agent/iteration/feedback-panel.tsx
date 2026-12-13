import { useEffect, useRef, useState, type PointerEvent } from 'react'
import {
  currentSelection,
  editorStore,
  useProject,
} from '@/editor/editor-store'
import { pausePlayback, playheadUs, seekPlayback } from '@/editor/playback'
import { previewCanvas } from '@/editor/preview-surface'
import { strings } from '@/i18n/strings'
import { currentRevision } from '../revision'
import {
  addFeedback,
  readReview,
  setFeedbackResolved,
  subscribeReviews,
  type Feedback,
  type Region,
} from './review-store'

const copy = strings.webFeedback
type Anchor = {
  timeUs: number
  layerId?: string
  region?: Region
  revision: number
}
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const pointOf = (event: PointerEvent<HTMLDivElement>) => {
  const b = previewCanvas.current?.getBoundingClientRect()
  if (!b || !b.width || !b.height) return null
  return {
    x: clamp((event.clientX - b.left) / b.width),
    y: clamp((event.clientY - b.top) / b.height),
  }
}
const anchorNow = (): Anchor => {
  const selected = currentSelection(editorStore.state)
  return {
    timeUs: playheadUs(),
    revision: currentRevision(),
    ...(selected && { layerId: selected.id }),
  }
}

export function FeedbackPanel() {
  const project = useProject()
  const [open, setOpen] = useState(false),
    [pin, setPin] = useState(false),
    [text, setText] = useState(''),
    [error, setError] = useState(''),
    [items, setItems] = useState<Feedback[]>([]),
    [anchor, setAnchor] = useState<Anchor | null>(null),
    [rect, setRect] = useState<Region | null>(null),
    [saving, setSaving] = useState(false)
  const drag = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    if (!open) return undefined
    let active = true
    const load = () => {
      void readReview(project.id).then(
        (r) => {
          if (active) setItems(r.feedback)
        },
        (e) => {
          if (active) setError(String(e))
        }
      )
    }
    load()
    const unsubscribe = subscribeReviews(load)
    return () => {
      active = false
      unsubscribe()
    }
  }, [open, project.id])
  const finish = (event: PointerEvent<HTMLDivElement>) => {
    const end = pointOf(event)
    const start = drag.current
    if (!start || !end) return
    const w = Math.max(0.01, Math.abs(end.x - start.x)),
      h = Math.max(0.01, Math.abs(end.y - start.y))
    const region = {
      x: Math.min(1 - w, Math.min(start.x, end.x)),
      y: Math.min(1 - h, Math.min(start.y, end.y)),
      width: w,
      height: h,
    }
    setRect(region)
    setAnchor({ ...anchorNow(), region })
    drag.current = null
    setPin(false)
  }
  const save = async () => {
    if (!text.trim() || saving) return
    setSaving(true)
    setError('')
    try {
      const a = anchor ?? anchorNow()
      const { revision, ...at } = a
      await addFeedback(project, revision, { text: text.trim(), ...at })
      setText('')
      setRect(null)
      setAnchor(anchorNow())
    } catch (e) {
      setError(String(e))
    } finally {
      setSaving(false)
    }
  }
  const toggle = () => {
    if (!open) {
      pausePlayback()
      setAnchor(anchorNow())
      setError('')
    }
    setOpen(!open)
    setPin(false)
    setRect(null)
    drag.current = null
  }
  const act = async (action: () => Promise<unknown>) => {
    try {
      await action()
    } catch (e) {
      setError(String(e))
    }
  }
  const bounds = previewCanvas.current?.getBoundingClientRect()
  const parent = previewCanvas.current?.parentElement?.getBoundingClientRect()
  return (
    <>
      {open && rect && bounds && parent && (
        <div
          aria-hidden='true'
          className='pointer-events-none absolute z-10 border-2 border-dashed border-primary'
          style={{
            left: bounds.left - parent.left + rect.x * bounds.width,
            top: bounds.top - parent.top + rect.y * bounds.height,
            width: rect.width * bounds.width,
            height: rect.height * bounds.height,
          }}
        />
      )}
      <button
        type='button'
        className='absolute right-2 top-2 z-20 rounded-md border bg-background px-3 py-1 text-xs shadow-sm'
        onClick={toggle}
      >
        {copy.title}
      </button>
      {pin && (
        <div
          role='presentation'
          className='absolute inset-0 z-30 cursor-crosshair touch-none border border-dashed border-primary'
          onPointerDown={(event) => {
            const p = pointOf(event)
            if (!p) return
            pausePlayback()
            drag.current = p
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerUp={finish}
          onPointerCancel={() => {
            drag.current = null
            setPin(false)
          }}
        >
          <span className='absolute left-2 top-2 rounded bg-background px-2 py-1 text-xs'>
            {copy.region}
          </span>
          <button
            type='button'
            className='absolute right-2 top-2 rounded bg-background px-2 py-1 text-xs'
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              setPin(false)
              drag.current = null
            }}
          >
            {copy.cancel}
          </button>
        </div>
      )}
      {open && !pin && (
        <aside
          aria-label={copy.title}
          className='absolute right-2 top-10 z-20 flex max-h-[85%] w-80 max-w-[95%] flex-col gap-2 overflow-auto rounded-lg border bg-background p-3 text-xs shadow-lg'
        >
          <div className='flex items-center justify-between'>
            <strong className='text-sm'>{copy.title}</strong>
            <button type='button' onClick={toggle}>
              {copy.close}
            </button>
          </div>
          <div className='flex items-center justify-between'>
            <span>
              {copy.at} {((anchor?.timeUs ?? 0) / 1e6).toFixed(3)} s{' '}
              {anchor?.layerId ? ' · ' + anchor.layerId.slice(0, 8) : ''}
            </span>
            <button
              type='button'
              className='underline'
              onClick={() => {
                pausePlayback()
                setAnchor(anchorNow())
                setRect(null)
              }}
            >
              {copy.currentTime}
            </button>
          </div>
          <button
            type='button'
            className='rounded border px-2 py-1'
            onClick={() => {
              pausePlayback()
              setPin(true)
            }}
          >
            {copy.pin}
            {rect ? ' ✓' : ''}
          </button>
          <textarea
            className='min-h-16 rounded border bg-background p-2'
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={4000}
            placeholder={copy.placeholder}
          />
          <button
            type='button'
            className='rounded bg-primary px-2 py-2 text-primary-foreground disabled:opacity-50'
            disabled={!text.trim() || saving}
            onClick={() => void save()}
          >
            {copy.save}
          </button>
          {error && (
            <p role='alert' className='text-destructive'>
              {error}
            </p>
          )}
          <button
            type='button'
            className='rounded border px-2 py-1'
            onClick={() =>
              void act(() =>
                navigator.clipboard.writeText(
                  JSON.stringify(
                    items.filter((i) => !i.resolved),
                    null,
                    2
                  )
                )
              )
            }
          >
            {copy.copy}
          </button>
          {items.length === 0 && (
            <p className='text-muted-foreground'>{copy.empty}</p>
          )}
          {items.map((item) => (
            <article key={item.id} className='space-y-1 border-t pt-2'>
              <div className='flex justify-between gap-2'>
                <button
                  type='button'
                  className='font-medium underline'
                  onClick={() => {
                    pausePlayback()
                    seekPlayback(item.timeUs)
                    setAnchor({
                      timeUs: item.timeUs,
                      revision: item.revision,
                      ...(item.layerId && { layerId: item.layerId }),
                      ...(item.region && { region: item.region }),
                    })
                    setRect(item.region ?? null)
                  }}
                >
                  {(item.timeUs / 1e6).toFixed(3)} s
                </button>
                <button
                  type='button'
                  onClick={() =>
                    void act(() =>
                      setFeedbackResolved(project.id, item.id, !item.resolved)
                    )
                  }
                >
                  {item.resolved ? copy.reopen : copy.resolve}
                </button>
              </div>
              <p
                className={
                  item.resolved
                    ? 'text-muted-foreground line-through'
                    : 'whitespace-pre-wrap break-words'
                }
              >
                {item.text}
              </p>
              {item.region && (
                <span className='text-muted-foreground'>{copy.pin} ✓</span>
              )}
            </article>
          ))}
        </aside>
      )}
    </>
  )
}
