import type { Asset } from '@trimo/core'
import { useEffect, useState } from 'react'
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
import { type CameraProblem, nextCamera } from './camera-error'
import { finishRecording, useRecorderOpen } from './recorder-store'
import {
  formatRecordedTime,
  type RecordingClock,
  recordedMs,
} from './recording-clock'
import { type CameraState, useCamera } from './use-camera'
import { useCameraTake } from './use-camera-take'

const copy = strings.recorder
const webCopy = strings.webRecorder

export function CameraRecorderDialog() {
  const open = useRecorderOpen()
  useEffect(() => () => finishRecording(null), [])
  return open ? <CameraRecorder /> : null
}

function CameraRecorder() {
  const camera = useCamera()
  const take = useCameraTake((asset: Asset) => finishRecording(asset))
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !take.busy) finishRecording(null)
      }}
    >
      <DialogContent aria-describedby={undefined} className='sm:max-w-2xl'>
        <DialogTitle>{copy.record}</DialogTitle>
        {camera.state.tag === 'problem' ? (
          <ProblemNotice
            problem={camera.state.problem}
            onRetry={camera.retry}
          />
        ) : (
          <>
            <CameraPreview state={camera.state} />
            {camera.state.tag === 'ready' && camera.state.muted ? (
              <p className='flex items-center gap-2 text-sm text-muted-foreground'>
                <MicOffIcon aria-hidden />
                {webCopy.muted}
              </p>
            ) : null}
            <div className='flex items-center justify-center gap-3'>
              {take.current ? (
                <>
                  <Elapsed clock={take.current.clock} />
                  <Button
                    variant='outline'
                    size='icon'
                    disabled={take.busy}
                    aria-label={
                      take.current.clock.pausedAt === null
                        ? copy.pause
                        : copy.resume
                    }
                    onClick={() =>
                      take.current && take.togglePause(take.current)
                    }
                  >
                    {take.current.clock.pausedAt === null ? (
                      <PauseIcon />
                    ) : (
                      <PlayIcon />
                    )}
                  </Button>
                  <Button
                    variant='outline'
                    disabled={take.busy}
                    onClick={() => take.current && take.stop(take.current)}
                  >
                    <StopIcon />
                    {copy.stopRecording}
                  </Button>
                </>
              ) : (
                <IdleControls
                  state={camera.state}
                  busy={take.busy}
                  onRecord={take.start}
                  onSwitch={camera.switchTo}
                />
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function CameraPreview({
  state,
}: {
  state: Exclude<CameraState, { tag: 'problem' }>
}) {
  return (
    <div className='aspect-video overflow-hidden rounded-md bg-media-frame'>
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
    </div>
  )
}

function IdleControls({
  state,
  busy,
  onRecord,
  onSwitch,
}: {
  state: Exclude<CameraState, { tag: 'problem' }>
  busy: boolean
  onRecord: (stream: MediaStream) => void
  onSwitch: (deviceId: string) => void
}) {
  const next =
    state.tag === 'ready' ? nextCamera(state.cameras, state.deviceId) : null
  return (
    <>
      <Button
        variant='destructive'
        disabled={state.tag !== 'ready' || busy}
        onClick={() => state.tag === 'ready' && onRecord(state.stream)}
      >
        <RecordIcon />
        {copy.startRecording}
      </Button>
      {next ? (
        <Button
          variant='outline'
          size='icon'
          disabled={busy}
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
