import type { Asset } from '@trimo/core'
import { type ReactNode, useEffect, useState } from 'react'
import CameraSwitchIcon from '~icons/material-symbols/cameraswitch'
import RecordIcon from '~icons/material-symbols/fiber-manual-record'
import MicOffIcon from '~icons/material-symbols/mic-off'
import PauseIcon from '~icons/material-symbols/pause'
import PlayIcon from '~icons/material-symbols/play-arrow'
import StopIcon from '~icons/material-symbols/stop'
import VideocamOffIcon from '~icons/material-symbols/videocam-off'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { strings } from '@/i18n/strings'
import { cn } from '@/lib/utils'
import { type CameraProblem, nextCamera } from './camera-error'
import { useRecorderSettings } from './recorder-settings'
import { finishRecording, useRecorderOpen } from './recorder-store'
import { RecorderToolbar } from './recorder-toolbar'
import {
  formatRecordedTime,
  type RecordingClock,
  recordedMs,
} from './recording-clock'
import { MirrorSwitch, ScriptPanel } from './script-panel'
import { Teleprompter } from './teleprompter'
import { type CameraState, useCamera } from './use-camera'
import { useCameraTake } from './use-camera-take'
import { useCountdown } from './use-countdown'

const copy = strings.recorder
const webCopy = strings.webRecorder

export function CameraRecorderDialog() {
  const open = useRecorderOpen()
  useEffect(() => () => finishRecording(null), [])
  return open ? <CameraRecorder /> : null
}

function CameraRecorder() {
  const settings = useRecorderSettings()
  const camera = useCamera(settings.quality)
  const take = useCameraTake((asset: Asset) => finishRecording(asset))
  const countdown = useCountdown(() => {
    if (camera.state.tag === 'ready') take.start(camera.state.stream)
  })
  const counting = countdown.left !== null
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !take.busy) finishRecording(null)
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        onEscapeKeyDown={(event) => {
          if (!counting) return
          event.preventDefault()
          countdown.cancel()
        }}
        className='flex max-h-[calc(100dvh-2rem)] flex-col overflow-y-auto sm:max-w-2xl [&>*]:shrink-0'
      >
        <DialogTitle>{copy.record}</DialogTitle>
        {camera.state.tag === 'problem' ? (
          <ProblemNotice
            problem={camera.state.problem}
            onRetry={camera.retry}
          />
        ) : (
          <>
            <RecorderToolbar
              locked={counting || take.busy || take.current !== null}
            />
            <CameraPreview
              state={camera.state}
              grid={settings.grid}
              counting={countdown.left}
            >
              <Teleprompter
                recording={take.current?.clock.pausedAt === null}
                take={take.current?.clock.startedAt ?? 0}
              />
            </CameraPreview>
            <CameraNotices state={camera.state} />
            <div className='flex items-center justify-center gap-3'>
              {take.current ? (
                <TakeControls take={take} current={take.current} />
              ) : (
                <IdleControls
                  state={camera.state}
                  busy={take.busy}
                  counting={counting}
                  onRecord={(stream) =>
                    settings.timer === 0
                      ? take.start(stream)
                      : countdown.begin(settings.timer)
                  }
                  onCancel={countdown.cancel}
                  onSwitch={camera.switchTo}
                />
              )}
            </div>
            {settings.prompter.visible && !take.current ? (
              <ScriptPanel>
                <MirrorSwitch />
              </ScriptPanel>
            ) : null}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function CameraNotices({
  state,
}: {
  state: Exclude<CameraState, { tag: 'problem' }>
}) {
  if (state.tag !== 'ready') return null
  return (
    <>
      {state.shortfall ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {webCopy.qualityFallback(state.shortfall)}
        </p>
      ) : null}
      {state.muted ? (
        <p className='flex items-center gap-2 text-sm text-muted-foreground'>
          <MicOffIcon aria-hidden />
          {webCopy.muted}
        </p>
      ) : null}
    </>
  )
}

function TakeControls({
  take,
  current,
}: {
  take: ReturnType<typeof useCameraTake>
  current: NonNullable<ReturnType<typeof useCameraTake>['current']>
}) {
  const running = current.clock.pausedAt === null
  return (
    <>
      <Elapsed clock={current.clock} />
      <Button
        variant='outline'
        size='icon'
        disabled={take.busy}
        aria-label={running ? copy.pause : copy.resume}
        onClick={() => take.togglePause(current)}
      >
        {running ? <PauseIcon /> : <PlayIcon />}
      </Button>
      <Button
        variant='outline'
        disabled={take.busy}
        onClick={() => take.stop(current)}
      >
        <StopIcon />
        {copy.stopRecording}
      </Button>
    </>
  )
}

function CameraPreview({
  state,
  grid,
  counting,
  children,
}: {
  state: Exclude<CameraState, { tag: 'problem' }>
  grid: boolean
  counting: number | null
  children: ReactNode
}) {
  return (
    <div className='relative aspect-video overflow-hidden rounded-md bg-media-frame'>
      {state.tag === 'ready' ? (
        <video
          ref={(node) => {
            if (node && node.srcObject !== state.stream)
              node.srcObject = state.stream
          }}
          autoPlay
          muted
          playsInline
          aria-label={strings.web.preview}
          className={
            state.mirrored
              ? 'size-full -scale-x-100 object-contain'
              : 'size-full object-contain'
          }
        />
      ) : (
        <p
          role='status'
          className='grid size-full place-items-center text-media-muted-foreground'
        >
          {strings.common.loading}
        </p>
      )}
      {grid ? <FramingGrid /> : null}
      {children}
      {counting === null ? null : (
        <p
          role='status'
          aria-label={webCopy.countdown}
          className='absolute inset-0 grid place-items-center bg-media-dim text-8xl font-semibold text-media-foreground tabular-nums'
        >
          {counting}
        </p>
      )}
    </div>
  )
}

function FramingGrid() {
  return (
    <div
      aria-hidden
      data-testid='framing-grid'
      className='pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3'
    >
      {Array.from({ length: 9 }, (_, cell) => (
        <div
          key={cell}
          className={cn(
            'border-media-line',
            cell % 3 !== 2 && 'border-r',
            cell < 6 && 'border-b'
          )}
        />
      ))}
    </div>
  )
}

function IdleControls({
  state,
  busy,
  counting,
  onRecord,
  onCancel,
  onSwitch,
}: {
  state: Exclude<CameraState, { tag: 'problem' }>
  busy: boolean
  counting: boolean
  onRecord: (stream: MediaStream) => void
  onCancel: () => void
  onSwitch: (deviceId: string) => void
}) {
  const next =
    state.tag === 'ready' ? nextCamera(state.cameras, state.deviceId) : null
  return (
    <>
      {counting ? (
        <Button variant='outline' autoFocus onClick={onCancel}>
          {copy.cancelCountdown}
        </Button>
      ) : (
        <Button
          variant='destructive'
          disabled={state.tag !== 'ready' || busy}
          onClick={() => state.tag === 'ready' && onRecord(state.stream)}
        >
          <RecordIcon />
          {copy.startRecording}
        </Button>
      )}
      {next ? (
        <Button
          variant='outline'
          size='icon'
          disabled={busy || counting}
          aria-label={copy.flip}
          onClick={() => onSwitch(next)}
        >
          <CameraSwitchIcon />
        </Button>
      ) : null}
    </>
  )
}

function Elapsed({ clock }: { clock: RecordingClock }) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(timer)
  }, [])
  return (
    <span
      role='timer'
      aria-label={webCopy.elapsed}
      className='flex min-w-16 items-center gap-1.5 font-mono text-sm tabular-nums'
    >
      <RecordIcon
        aria-hidden
        className={
          clock.pausedAt === null
            ? 'animate-pulse text-destructive'
            : 'text-muted-foreground'
        }
      />
      {clock.pausedAt === null ? null : `${copy.paused} · `}
      {formatRecordedTime(recordedMs(clock, now))}
    </span>
  )
}

const PROBLEMS = {
  denied: {
    title: copy.permissionTitle,
    body: [copy.permissionBody, webCopy.deniedHint],
    retry: copy.allow,
  },
  missing: {
    title: webCopy.noCamera,
    body: [webCopy.noCameraBody],
    retry: strings.export.tryAgain,
  },
  busy: {
    title: copy.cameraFailed,
    body: [copy.cameraFailedBody],
    retry: strings.export.tryAgain,
  },
}

function ProblemNotice({
  problem,
  onRetry,
}: {
  problem: CameraProblem
  onRetry: () => void
}) {
  const text = PROBLEMS[problem]
  return (
    <div
      role='alert'
      className='grid justify-items-center gap-3 py-6 text-center'
    >
      <VideocamOffIcon aria-hidden className='size-10 text-muted-foreground' />
      <p className='font-medium'>{text.title}</p>
      {text.body.map((line) => (
        <p key={line} className='max-w-sm text-sm text-muted-foreground'>
          {line}
        </p>
      ))}
      <Button onClick={onRetry}>{text.retry}</Button>
    </div>
  )
}
