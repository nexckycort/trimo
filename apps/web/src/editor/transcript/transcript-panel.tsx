import { useSelector } from '@tanstack/react-store'
import {
  cutTranscript,
  type Project,
  MAX_TRANSCRIPT_MINUTES,
  planTranscriptCut,
  sameTranscriptSource,
  toggleTranscriptSelection,
  transcriptSource,
} from '@trimo/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import {
  cancelCaptions,
  captionsStore,
  checkModel,
  downloadModel,
} from '../captions/captions-store'
import {
  CAPTION_LANGUAGES,
  WHISPER_DOWNLOAD_MB,
} from '../captions/whisper-protocol'
import { edit, editorStore } from '../editor-store'
import { pausePlayback, seekPlayback } from '../playback'
import { PanelField } from '../text/panel-field'
import { useSelectedClip, useToolState } from '../tools/tool-hooks'
import { type ReadyTranscript, useTranscript } from './use-transcript'

const labels = strings.transcript

export function TranscriptPanel() {
  const project = useToolState((state) => state.project)
  const clip = useSelectedClip()
  if (!clip) return null
  const target = transcriptSource(project, clip.id)
  if (target.status !== 'ready')
    return (
      <p role='status' className='text-sm text-muted-foreground'>
        {target.status === 'tooLong'
          ? labels.tooLong(MAX_TRANSCRIPT_MINUTES)
          : labels.unsupported}
      </p>
    )

  return (
    <TranscriptEditor
      key={project.id + ':' + clip.id}
      project={project}
      source={target.source}
    />
  )
}

function TranscriptEditor({
  project,
  source,
}: {
  project: Project
  source: ReadyTranscript['source']
}) {
  const model = useSelector(captionsStore, (state) => state.model)
  const device = useSelector(captionsStore, (state) => state.device)
  const [language, setLanguage] = useState(captionsStore.state.language)
  const { analysis, start, cancel, reset } = useTranscript()

  useEffect(() => {
    void checkModel()
  }, [])

  const recognized = analysis.status === 'ready' ? analysis : null

  const stale = recognized && !sameTranscriptSource(source, recognized.source)
  const working = analysis.status === 'working'
  const active = working || model === 'downloading'
  const status = transcriptStatus(
    analysis.status,
    model === 'checking',
    !!stale
  )

  return (
    <div className='flex flex-col gap-3'>
      <p className='text-sm text-muted-foreground'>
        {strings.webTranscript.hint}
      </p>
      <PanelField label={strings.captions.language}>
        <select
          aria-label={strings.captions.language}
          value={language}
          disabled={active}
          onChange={(event) => {
            setLanguage(CAPTION_LANGUAGES[event.currentTarget.selectedIndex]!)
            reset()
          }}
          className='h-9 w-full rounded-md border border-input bg-background px-2 text-sm disabled:opacity-50'
        >
          {CAPTION_LANGUAGES.map((id) => (
            <option key={id} value={id}>
              {id === 'auto'
                ? strings.webCaptions.autoLabel
                : strings.captions.languages[id]}
            </option>
          ))}
        </select>
      </PanelField>
      {model === 'missing' && device && (
        <Button variant='secondary' onClick={() => void downloadModel()}>
          {strings.webCaptions.download(
            String(WHISPER_DOWNLOAD_MB[device]) + ' MB'
          )}
        </Button>
      )}
      {model === 'ready' && !working && (
        <Button
          variant={recognized ? 'outline' : 'default'}
          onClick={() => {
            if (!device) return
            void start(source, language, device)
          }}
        >
          {recognized ? labels.again : labels.transcribe}
        </Button>
      )}
      {active && <TranscriptProgress analysis={analysis} cancel={cancel} />}
      {status && (
        <p role='status' className='text-sm text-muted-foreground'>
          {status}
        </p>
      )}
      {recognized && !stale && (
        <TranscriptSelection
          project={project}
          recognized={recognized}
          reset={reset}
        />
      )}
      <p className='text-xs text-muted-foreground'>
        {strings.webTranscript.local}
      </p>
    </div>
  )
}

const transcriptStatus = (
  status: ReturnType<typeof useTranscript>['analysis']['status'],
  checking: boolean,
  stale: boolean
) => {
  if (stale) return labels.stale
  if (checking) return strings.webCaptions.checking
  if (status === 'failed' || status === 'empty' || status === 'cancelled')
    return labels[status]
  return null
}

function TranscriptProgress({
  analysis,
  cancel,
}: {
  analysis: ReturnType<typeof useTranscript>['analysis']
  cancel: () => void
}) {
  const downloadProgress = useSelector(captionsStore, (state) => state.progress)
  const working = analysis.status === 'working'
  const label = working ? labels.busy : strings.webCaptions.downloading
  return (
    <div className='flex flex-col gap-2'>
      <p role='status' className='text-sm text-muted-foreground'>
        {label}
      </p>
      <progress
        aria-label={label}
        max={1}
        value={working ? analysis.progress : downloadProgress}
        className='w-full accent-primary'
      />
      <Button variant='ghost' onClick={working ? cancel : cancelCaptions}>
        {strings.common.cancel}
      </Button>
    </div>
  )
}

function TranscriptSelection({
  project,
  recognized,
  reset,
}: {
  project: Project
  recognized: ReadyTranscript
  reset: () => void
}) {
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set())
  const anchor = useRef<number | null>(null)
  const [review, setReview] = useState(false)
  const suggestions = useMemo(() => new Set(recognized.fillers), [recognized])
  const plan = planTranscriptCut(
    project,
    recognized.source,
    recognized.words,
    picked
  )
  const first = recognized.words.find((_, index) => picked.has(index))
  const summary =
    plan.status === 'ready'
      ? labels.summary(picked.size, seconds(plan.removedUs))
      : plan.status !== 'empty'
        ? labels[plan.status]
        : ''

  const clear = () => {
    setPicked(new Set())
    anchor.current = null
  }
  const apply = () => {
    if (plan.status !== 'ready') return
    const current = editorStore.state.history.present
    const next = cutTranscript(
      current,
      recognized.source,
      recognized.words,
      picked,
      () => crypto.randomUUID()
    )
    if (next === current) {
      toast.error(labels.stale)
      return
    }
    pausePlayback()
    edit(() => next)
    seekPlayback(plan.ranges[0]!.startUs)
    reset()
    toast(labels.done)
  }

  return (
    <>
      <div className='flex max-h-64 flex-wrap content-start gap-1.5 overflow-y-auto rounded-md border p-2'>
        {recognized.words.map((word, index) => {
          const suggested = suggestions.has(index)
          return (
            <Button
              key={`${word.startUs}:${word.endUs}:${word.text}`}
              variant={picked.has(index) ? 'default' : 'outline'}
              size='sm'
              aria-label={labels.word(word.text, seconds(word.startUs) + ' s')}
              aria-pressed={picked.has(index)}
              disabled={!word.timed}
              title={
                !word.timed
                  ? labels.untimed
                  : suggested
                    ? labels.suggestion
                    : undefined
              }
              className={cn(
                'disabled:pointer-events-auto disabled:cursor-not-allowed',
                suggested &&
                  !picked.has(index) &&
                  'border-dashed border-primary'
              )}
              onClick={(event) => {
                setPicked(
                  toggleTranscriptSelection(
                    recognized.words,
                    picked,
                    anchor.current,
                    index,
                    event.shiftKey
                  )
                )
                if (!event.shiftKey || anchor.current === null)
                  anchor.current = index
              }}
            >
              {word.text}
            </Button>
          )
        })}
      </div>
      {suggestions.size > 0 && (
        <Button
          size='sm'
          variant='secondary'
          onClick={() => {
            setPicked((current) => new Set([...current, ...suggestions]))
            anchor.current = null
          }}
        >
          {labels.selectFillers(suggestions.size)}
        </Button>
      )}
      {picked.size > 0 && (
        <div className='flex flex-wrap gap-1'>
          <Button
            size='sm'
            variant='outline'
            onClick={() => {
              if (!first) return
              pausePlayback()
              seekPlayback(first.startUs)
            }}
          >
            {labels.seek}
          </Button>
          <Button size='sm' variant='ghost' onClick={clear}>
            {labels.clear}
          </Button>
        </div>
      )}
      <p role='status' className='text-sm text-muted-foreground'>
        {summary}
      </p>
      <Button
        disabled={plan.status !== 'ready'}
        onClick={() => setReview(true)}
      >
        {labels.review}
      </Button>
      <AlertDialog open={review} onOpenChange={setReview}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{labels.confirm}</AlertDialogTitle>
            <AlertDialogDescription>
              {summary} {labels.confirmHint}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{strings.common.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={apply}
              disabled={plan.status !== 'ready'}
            >
              {labels.remove}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

const seconds = (value: number) => (value / 1e6).toFixed(2)
