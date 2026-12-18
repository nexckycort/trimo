import {
  captionReplacements,
  captionShiftRangeUs,
  formatTimecode,
  type Project,
  replaceCaptionText,
  shiftCaptions,
} from '@trimo/core'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { language, strings } from '@/i18n/strings'
import { edit } from '../editor-store'
import { writePlayheadUs } from '../timeline/playhead'
import { clamp } from '../timeline/view'
import { transport } from '../transport'

const copy = strings.webCaptions.batch

export function CaptionBatchPanel({ project }: { project: Project }) {
  const [mode, setMode] = useState<'replace' | 'sync' | null>(null)
  return (
    <section aria-label={copy.tools} className='flex flex-col gap-2'>
      <div className='flex flex-wrap gap-1.5'>
        <Button
          size='sm'
          variant={mode === 'replace' ? 'secondary' : 'outline'}
          aria-expanded={mode === 'replace'}
          onClick={() => setMode(mode === 'replace' ? null : 'replace')}
        >
          {copy.replace}
        </Button>
        <Button
          size='sm'
          variant={mode === 'sync' ? 'secondary' : 'outline'}
          aria-expanded={mode === 'sync'}
          onClick={() => setMode(mode === 'sync' ? null : 'sync')}
        >
          {copy.sync}
        </Button>
      </div>
      {mode === 'replace' ? (
        <ReplaceForm project={project} />
      ) : mode === 'sync' ? (
        <ShiftForm project={project} />
      ) : null}
    </section>
  )
}

function ReplaceForm({ project }: { project: Project }) {
  const [find, setFind] = useState('')
  const [replacement, setReplacement] = useState('')
  const [wholeWord, setWholeWord] = useState(true)
  const [matchCase, setMatchCase] = useState(false)
  const search = useMemo(
    () => ({ find, replacement, wholeWord, matchCase }),
    [find, replacement, wholeWord, matchCase]
  )
  const preview = useMemo(
    () => captionReplacements(project, search),
    [project, search]
  )
  return (
    <form
      className='flex flex-col gap-2 rounded-md border p-2.5'
      onSubmit={(event) => {
        event.preventDefault()
        if (!preview.changes.length) return
        edit((current) => replaceCaptionText(current, search))
        setFind('')
      }}
    >
      <label className='space-y-1 text-xs text-muted-foreground'>
        <span>{copy.find}</span>
        <Input
          value={find}
          onChange={(event) => setFind(event.currentTarget.value)}
          maxLength={200}
        />
      </label>
      <label className='space-y-1 text-xs text-muted-foreground'>
        <span>{copy.replacement}</span>
        <Input
          value={replacement}
          onChange={(event) => setReplacement(event.currentTarget.value)}
          maxLength={200}
        />
      </label>
      <div className='flex flex-wrap gap-x-3 gap-y-1'>
        <label className='flex items-center gap-1.5 text-xs'>
          <input
            type='checkbox'
            checked={wholeWord}
            onChange={(event) => setWholeWord(event.currentTarget.checked)}
          />
          {copy.wholeWord}
        </label>
        <label className='flex items-center gap-1.5 text-xs'>
          <input
            type='checkbox'
            checked={matchCase}
            onChange={(event) => setMatchCase(event.currentTarget.checked)}
          />
          {copy.matchCase}
        </label>
      </div>
      <p role='status' className='text-xs text-muted-foreground'>
        {find !== ''
          ? copy.replaceCount(preview.changes.length)
          : copy.replaceHelp}
        {preview.skipped > 0 ? ` ${copy.skipCount(preview.skipped)}` : null}
      </p>
      {preview.changes.length > 0 ? (
        <ol aria-label={copy.preview} className='space-y-2'>
          {preview.changes.slice(0, 3).map(({ id, startUs, before, after }) => (
            <li key={id} className='rounded-md bg-muted p-2 text-xs'>
              <button
                type='button'
                aria-label={strings.captions.lineAt(formatTimecode(startUs))}
                className='text-muted-foreground underline tabular-nums'
                onClick={() => writePlayheadUs(transport.playhead, startUs)}
              >
                {formatTimecode(startUs)}
              </button>
              <del
                className='block truncate whitespace-pre text-muted-foreground'
                title={before}
              >
                {before}
              </del>
              <ins
                className='block truncate whitespace-pre no-underline'
                title={after}
              >
                {after}
              </ins>
            </li>
          ))}
        </ol>
      ) : null}
      <Button size='sm' type='submit' disabled={preview.changes.length === 0}>
        {copy.applyReplacement}
      </Button>
    </form>
  )
}

function ShiftForm({ project }: { project: Project }) {
  const [milliseconds, setMilliseconds] = useState('')
  const offsetFormat = useMemo(
    () =>
      new Intl.NumberFormat(language, {
        signDisplay: 'exceptZero',
        maximumFractionDigits: 3,
      }),
    []
  )
  const range = useMemo(() => captionShiftRangeUs(project), [project])
  if (!range) return null
  const parsedUs = Math.round(Number(milliseconds) * 1000)
  const offsetUs =
    milliseconds.trim() === '' || !Number.isFinite(parsedUs) ? null : parsedUs
  const appliedUs =
    offsetUs === null ? 0 : clamp(offsetUs, range.minUs, range.maxUs)
  const firstUs = -range.minUs
  return (
    <form
      className='flex flex-col gap-2 rounded-md border p-2.5'
      onSubmit={(event) => {
        event.preventDefault()
        if (offsetUs === null || !appliedUs) return
        edit((current) => shiftCaptions(current, offsetUs))
        setMilliseconds('')
      }}
    >
      <label className='space-y-1 text-xs text-muted-foreground'>
        <span>{copy.offset}</span>
        <Input
          type='number'
          step='any'
          placeholder='-250'
          value={milliseconds}
          onChange={(event) => setMilliseconds(event.currentTarget.value)}
        />
      </label>
      <p className='text-xs text-muted-foreground'>{copy.offsetHelp}</p>
      {offsetUs ? (
        <p role='status' className='text-xs text-muted-foreground'>
          {appliedUs === 0 ? (
            offsetUs < 0 ? (
              copy.atStart
            ) : (
              copy.atEnd
            )
          ) : (
            <>
              {offsetUs !== appliedUs
                ? copy.limited(offsetFormat.format(appliedUs / 1000))
                : null}{' '}
              {copy.firstCue(
                formatCueTime(firstUs),
                formatCueTime(firstUs + appliedUs)
              )}
            </>
          )}
        </p>
      ) : null}
      <Button size='sm' type='submit' disabled={!appliedUs}>
        {copy.applyShift}
      </Button>
    </form>
  )
}

const formatCueTime = (us: number) =>
  `${formatTimecode(us)}.${String(us % 1_000_000)
    .padStart(6, '0')
    .slice(0, us % 1000 ? 6 : 3)}`
