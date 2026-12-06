import { addAudioClip, projectDurationUs } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { removeFile } from '@/storage/opfs'
import { edit, editorStore, select } from '../editor-store'
import { playheadUs, transport } from '../transport'
import type { prepareRecording } from './recording'

type Phase =
  | 'ready'
  | 'preparing'
  | 'countdown'
  | 'recording'
  | 'saving'
  | 'failed'
  | 'denied'
type Recording = Awaited<ReturnType<typeof prepareRecording>>

type Take = {
  controller: AbortController
  recording?: Recording
  timer?: ReturnType<typeof setInterval> | undefined
  startUs?: number
}

const COUNTDOWN = 3

export function VoiceOverPanel() {
  const [phase, setPhase] = useState<Phase>('ready')
  const [count, setCount] = useState(COUNTDOWN)
  const [muted, setMuted] = useState(false)
  const mutedRef = useRef(false)
  const meter = useRef<HTMLMeterElement>(null)
  const take = useRef<Take | null>(null)

  useEffect(
    () => () => {
      const active = take.current
      take.current = null
      if (!active) return
      clearInterval(active.timer)
      active.controller.abort()
      if (active.startUs !== undefined) transport.pause()
      transport.setMuted?.(false)
    },
    []
  )

  const stop = async (active: Take, projectId: string) => {
    if (!active.recording || active.startUs === undefined || !active.timer)
      return
    clearInterval(active.timer)
    active.timer = undefined
    transport.pause()
    transport.setMuted?.(false)
    setPhase('saving')
    const asset = await active.recording.stop().catch(() => null)
    active.recording.dispose()
    if (
      take.current !== active ||
      editorStore.state.history.present.id !== projectId
    ) {
      if (asset) await removeFile(asset.uri).catch(() => undefined)
      return
    }
    take.current = null
    if (!asset) {
      setPhase('failed')
      return
    }
    const clipId = crypto.randomUUID()
    const atUs = active.startUs
    edit((project) => addAudioClip(project, asset, clipId, atUs))
    select({ scope: 'audio', id: clipId })
  }

  const start = async () => {
    if (take.current) return
    const project = editorStore.state.history.present
    const active: Take = { controller: new AbortController() }
    take.current = active
    transport.pause()
    setPhase('preparing')
    const recording = await import('./recording')
      .then(({ prepareRecording }) =>
        prepareRecording(active.controller.signal, (amplitude) => {
          if (meter.current)
            meter.current.value = Math.max(0, 1 + Math.log10(amplitude) / 3)
        })
      )
      .catch((error: unknown) => {
        if (take.current === active) {
          active.controller.abort()
          take.current = null
          setPhase(
            error instanceof DOMException && error.name === 'NotAllowedError'
              ? 'denied'
              : 'failed'
          )
        }
        return null
      })
    if (!recording || take.current !== active) return
    active.recording = recording
    setCount(COUNTDOWN)
    setPhase('countdown')
    const startAt = performance.now() + COUNTDOWN * 1000
    active.timer = setInterval(() => {
      const remaining = Math.ceil((startAt - performance.now()) / 1000)
      if (remaining > 0) {
        setCount(remaining)
        return
      }
      clearInterval(active.timer)
      active.startUs = playheadUs()
      transport.setMuted?.(mutedRef.current)
      transport.play?.()
      recording.start()
      setPhase('recording')
      const endUs = projectDurationUs(editorStore.state.history.present)
      active.timer = setInterval(() => {
        if (
          active.startUs !== undefined &&
          active.startUs < endUs &&
          playheadUs() >= endUs
        )
          void stop(active, project.id)
      }, 50)
    }, 100)
  }

  if (phase === 'saving' || phase === 'preparing')
    return <p role='status'>{strings.common.loading}</p>

  return (
    <div className='flex flex-col gap-3'>
      {phase === 'failed' || phase === 'denied' ? (
        <p role='alert'>
          {phase === 'denied'
            ? strings.voiceOver.denied
            : strings.voiceOver.failed}
        </p>
      ) : null}
      {phase === 'countdown' ? (
        <p role='status' className='text-2xl tabular-nums'>
          {count}
        </p>
      ) : null}
      {phase === 'recording' ? (
        <div className='flex flex-col gap-2'>
          <p role='status'>{strings.voiceOver.recording}</p>
          <meter
            ref={meter}
            aria-label={strings.voiceOver.level}
            min={0}
            max={1}
            className='w-full accent-primary'
          />
          <Button
            variant='destructive'
            onClick={() => {
              if (take.current)
                void stop(take.current, editorStore.state.history.present.id)
            }}
          >
            {strings.voiceOver.stop}
          </Button>
        </div>
      ) : phase !== 'countdown' ? (
        <Button variant='destructive' onClick={() => void start()}>
          {strings.voiceOver.record}
        </Button>
      ) : null}
      <label className='flex items-center gap-2 text-sm'>
        <input
          type='checkbox'
          className='accent-primary'
          checked={muted}
          onChange={(event) => {
            const checked = event.currentTarget.checked
            mutedRef.current = checked
            setMuted(checked)
            if (phase === 'recording') transport.setMuted?.(checked)
          }}
        />
        {strings.voiceOver.muteVideo}
      </label>
    </div>
  )
}
