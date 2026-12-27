import {
  addStoryboardMarkers,
  canMoveShot,
  cueInTimeline,
  decodeStoryboard,
  encodeStoryboard,
  formatTimecode,
  MAX_SHOTS,
  moveShot,
  projectDurationUs,
  SHOT_STATUSES,
  type Shot,
  type ShotStatus,
} from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import ArrowDownwardIcon from '~icons/material-symbols/arrow-downward'
import ArrowUpwardIcon from '~icons/material-symbols/arrow-upward'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { readStoryboard, writeStoryboard } from '@/projects/project-storage'
import { edit, editorStore } from '../editor-store'
import { seekPlayback } from '../playback'
import { ReadFailure } from '../read-failure'
import { useToolState } from '../tools/tool-hooks'
import { ShotForm } from './shot-form'

const copy = strings.storyboard
type Board = ReturnType<typeof decodeStoryboard>

export function StoryboardPanel() {
  const projectId = useToolState((state) => state.project.id)
  return <ProjectBoard key={projectId} projectId={projectId} />
}

function ProjectBoard({ projectId }: { projectId: string }) {
  const durationUs = useToolState((state) => projectDurationUs(state.project))
  const [board, setBoard] = useState<'loading' | 'failed' | Board>('loading')
  const writes = useRef<Promise<Board> | null>(null)
  const [selection, setSelection] = useState<'new' | Shot | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Shot | null>(null)
  const [filter, setFilter] = useState<'all' | ShotStatus>('all')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (board !== 'loading') return
    const read = readStoryboard(projectId).then(decodeStoryboard)
    writes.current = read
    void read.then(
      (value) => {
        if (writes.current === read) setBoard(value)
      },
      () => {
        if (writes.current === read) setBoard('failed')
      }
    )
  }, [projectId, board])

  if (board === 'loading') return null
  if (board === 'failed')
    return (
      <ReadFailure
        message={copy.readFailed}
        retry={() => setBoard('loading')}
      />
    )
  function commit(next: readonly Shot[]) {
    if (!writes.current) return
    const updated: Board = { _tag: 'Ok', shots: next }
    setBoard(updated)
    setNotice('')
    setError('')
    const write: Promise<Board> = writes.current.then((previous) =>
      writeStoryboard(projectId, encodeStoryboard(next)).then(
        () => updated,
        () => {
          if (writes.current === write) {
            setBoard(previous)
            setError(copy.cannotSave)
          }
          return previous
        }
      )
    )
    writes.current = write
    const warn = (event: BeforeUnloadEvent) => {
      if (writes.current === write) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    void write.finally(() => window.removeEventListener('beforeunload', warn))
  }

  if (board._tag === 'Corrupt')
    return <CorruptBoard error={error} reset={() => commit([])} />

  const shots = board.shots

  function copyCues() {
    const project = editorStore.state.history.present
    if (project.id !== projectId) return
    const next = addStoryboardMarkers(project, shots, () => crypto.randomUUID())
    const count = next.markers.length - project.markers.length
    if (count > 0) edit(() => next)
    setNotice(count > 0 ? copy.markers(count) : copy.unchanged)
  }

  const visible = shots
    .map((shot, index) => ({ shot, index }))
    .filter((entry) => filter === 'all' || filter === entry.shot.status)

  return (
    <div className='flex min-w-0 flex-col gap-3'>
      <p className='text-xs leading-relaxed text-muted-foreground'>
        {copy.local}
      </p>
      <p className='rounded-md bg-muted px-3 py-2 text-xs font-medium'>
        {copy.summary(
          shots.filter((shot) => shot.status !== 'planned').length,
          shots.filter((shot) => shot.status === 'inCut').length,
          shots.length
        )}
      </p>
      {error && (
        <p role='alert' className='text-sm text-destructive'>
          {error}
        </p>
      )}
      {selection ? (
        <ShotForm
          key={selection === 'new' ? 'new' : selection.id}
          shot={selection === 'new' ? undefined : selection}
          canCapture={durationUs > 0}
          cancel={() => {
            setSelection(null)
            setError('')
          }}
          save={(draft) => {
            const next =
              selection === 'new'
                ? [...shots, { ...draft, id: crypto.randomUUID() }]
                : shots.map((shot) =>
                    shot.id === selection.id ? { id: shot.id, ...draft } : shot
                  )
            commit(next)
            if (filter !== 'all' && filter !== draft.status) setFilter('all')
            setSelection(null)
          }}
        />
      ) : (
        <Button
          type='button'
          size='sm'
          disabled={shots.length >= MAX_SHOTS}
          onClick={() => setSelection('new')}
        >
          {copy.add}
        </Button>
      )}
      {shots.length === 0 && (
        <p className='text-sm text-muted-foreground'>{copy.preflight}</p>
      )}
      {shots.length > 0 && (
        <>
          <label className='flex flex-col gap-1 text-xs font-medium'>
            {copy.filter}
            <select
              value={filter}
              aria-label={copy.filter}
              className='h-9 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:ring-2 focus-visible:ring-ring'
              onChange={(event) =>
                setFilter(
                  SHOT_STATUSES.find((value) => value === event.target.value) ??
                    'all'
                )
              }
            >
              <option value='all'>{copy.all}</option>
              {SHOT_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {copy.status[value]}
                </option>
              ))}
            </select>
          </label>
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              disabled={
                !shots.some((shot) => cueInTimeline(shot.cueUs, durationUs))
              }
              onClick={copyCues}
            >
              {copy.mark}
            </Button>
            <span role='status' className='text-xs text-muted-foreground'>
              {notice}
            </span>
          </div>
          {visible.length === 0 && (
            <p className='text-xs text-muted-foreground'>{copy.noMatches}</p>
          )}
          <ol className='space-y-2'>
            {visible.map(({ shot, index }) => {
              const timeUs = shot.cueUs
              const cue = timeUs === null ? copy.noCue : cueLabel(timeUs)
              return (
                <li key={shot.id} className='space-y-2 rounded-lg border p-2.5'>
                  <div className='flex flex-wrap items-center justify-between gap-1.5'>
                    <span className='text-xs text-muted-foreground tabular-nums'>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className='rounded-full bg-muted px-2 py-0.5 text-xs font-medium'>
                      {copy.status[shot.status]}
                    </span>
                  </div>
                  <h3 className='text-sm font-semibold break-words'>
                    {shot.title}
                  </h3>
                  {shot.notes && (
                    <p className='text-xs break-words whitespace-pre-wrap text-muted-foreground'>
                      {shot.notes}
                    </p>
                  )}
                  <div className='text-xs text-muted-foreground'>
                    {cueInTimeline(timeUs, durationUs) ? (
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='h-7 px-1.5 tabular-nums'
                        aria-label={copy.jump + ': ' + shot.title + ' ' + cue}
                        onClick={() => seekPlayback(timeUs)}
                      >
                        {cue}
                      </Button>
                    ) : timeUs === null ? (
                      cue
                    ) : (
                      cue + ' · ' + copy.outside
                    )}
                  </div>
                  <div className='flex flex-wrap gap-1'>
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      disabled={!!selection}
                      aria-label={copy.edit + ': ' + shot.title}
                      onClick={() => setSelection(shot)}
                    >
                      {copy.edit}
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      disabled={
                        !!selection || !canMoveShot(shots, shot.id, -1, filter)
                      }
                      aria-label={copy.up + ': ' + shot.title}
                      onClick={() =>
                        commit(moveShot(shots, shot.id, -1, filter))
                      }
                    >
                      <ArrowUpwardIcon />
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      disabled={
                        !!selection || !canMoveShot(shots, shot.id, 1, filter)
                      }
                      aria-label={copy.down + ': ' + shot.title}
                      onClick={() =>
                        commit(moveShot(shots, shot.id, 1, filter))
                      }
                    >
                      <ArrowDownwardIcon />
                    </Button>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      disabled={!!selection}
                      aria-label={strings.common.delete + ': ' + shot.title}
                      onClick={() => setPendingDelete(shot)}
                    >
                      {strings.common.delete}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ol>
        </>
      )}
      <AlertDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogTitle>{copy.deleteTitle}</AlertDialogTitle>
          <AlertDialogDescription>{copy.deleteBody}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                commit(shots.filter((shot) => shot.id !== pendingDelete?.id))
              }
            >
              {strings.common.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function cueLabel(us: number) {
  const micros = us % 1_000_000
  const decimal =
    micros === 0
      ? ''
      : copy.decimalSeparator +
        String(micros).padStart(6, '0').replace(/0+$/, '')
  return formatTimecode(us) + decimal
}

function CorruptBoard({ error, reset }: { error: string; reset: () => void }) {
  const [resetting, setResetting] = useState(false)
  return (
    <div className='flex flex-col gap-3'>
      <p role='alert' className='text-sm text-destructive'>
        {error || copy.invalidSaved}
      </p>
      <Button size='sm' onClick={() => setResetting(true)}>
        {copy.reset}
      </Button>
      <AlertDialog open={resetting} onOpenChange={setResetting}>
        <AlertDialogContent>
          <AlertDialogTitle>{copy.resetTitle}</AlertDialogTitle>
          <AlertDialogDescription>{copy.resetBody}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={reset}>{copy.reset}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
