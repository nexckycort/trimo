import {
  MAX_SHOT_NOTES,
  MAX_SHOT_TITLE,
  SHOT_STATUSES,
  type ShotDraft,
  type ShotStatus,
} from '@trimo/core'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { strings } from '@/i18n/strings'
import { playheadUs } from '../transport'

const copy = strings.storyboard

type Props = {
  shot: ShotDraft | undefined
  canCapture: boolean
  save: (shot: ShotDraft) => void
  cancel: () => void
}

const selectStyle =
  'h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring'

export function ShotForm({ shot, canCapture, save, cancel }: Props) {
  const [title, setTitle] = useState(shot?.title ?? '')
  const [notes, setNotes] = useState(shot?.notes ?? '')
  const [status, setStatus] = useState<ShotStatus>(shot?.status ?? 'planned')
  const [cue, setCue] = useState(
    shot?.cueUs == null ? '' : String(shot.cueUs / 1_000_000)
  )
  const [message, setMessage] = useState('')
  const cueHint = useId()
  return (
    <form
      className='flex flex-col gap-3 rounded-lg border bg-background p-3'
      onSubmit={(event) => {
        event.preventDefault()
        const cueUs =
          cue.trim() === ''
            ? null
            : Math.round(Number(cue.trim().replace(',', '.')) * 1_000_000)
        if (!title.trim()) {
          setMessage(copy.emptyTitle)
          return
        }
        if (
          cueUs !== null &&
          (!/^\d+(?:[.,]\d{1,6})?$/.test(cue.trim()) ||
            !Number.isSafeInteger(cueUs))
        ) {
          setMessage(copy.cueInvalid)
          return
        }
        setMessage('')
        save({ title: title.trim(), notes: notes.trim(), status, cueUs })
      }}
    >
      <label className='flex flex-col gap-1 text-xs font-medium'>
        {copy.fieldTitle}
        <Input
          required
          value={title}
          maxLength={MAX_SHOT_TITLE}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      <label className='flex flex-col gap-1 text-xs font-medium'>
        {copy.fieldNotes}
        <Textarea
          value={notes}
          rows={3}
          maxLength={MAX_SHOT_NOTES}
          className='min-h-16'
          onChange={(event) => setNotes(event.target.value)}
        />
      </label>
      <label className='flex flex-col gap-1 text-xs font-medium'>
        {copy.fieldStatus}
        <select
          value={status}
          aria-label={copy.fieldStatus}
          className={selectStyle}
          onChange={(event) => {
            const selected = SHOT_STATUSES.find(
              (item) => item === event.target.value
            )
            if (selected) setStatus(selected)
          }}
        >
          {SHOT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {copy.status[value]}
            </option>
          ))}
        </select>
      </label>
      <label className='flex flex-col gap-1 text-xs font-medium'>
        {copy.fieldCue}
        <Input
          inputMode='decimal'
          maxLength={17}
          value={cue}
          aria-describedby={cueHint}
          onChange={(event) => setCue(event.target.value)}
        />
      </label>
      <p id={cueHint} className='text-xs text-muted-foreground'>
        {copy.cueHint}
      </p>
      <div className='flex flex-wrap gap-1.5'>
        <Button
          type='button'
          variant='secondary'
          size='sm'
          disabled={!canCapture}
          onClick={() => setCue(String(playheadUs() / 1_000_000))}
        >
          {copy.capturePlayhead}
        </Button>
        {cue && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => setCue('')}
          >
            {copy.unset}
          </Button>
        )}
      </div>
      {message && (
        <p role='alert' className='text-xs text-destructive'>
          {message}
        </p>
      )}
      <div className='flex flex-wrap gap-1.5'>
        <Button type='submit' size='sm'>
          {strings.common.save}
        </Button>
        <Button type='button' size='sm' variant='outline' onClick={cancel}>
          {strings.common.cancel}
        </Button>
      </div>
    </form>
  )
}
