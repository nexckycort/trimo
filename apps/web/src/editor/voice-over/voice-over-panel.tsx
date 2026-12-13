import { addAudioClip, setAudioClipVoice } from '@trimo/core'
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
  projectId: string
  recording?: Recording
  timer?: ReturnType<typeof setInterval> | undefined
  startUs?: number
  startClockUs?: number
  capturedSinceMs?: number
  heardUs?: number
  played?: boolean
}

const COUNTDOWN = 3
const TICK_MS = 50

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
      transport.setMuted(false)
    },
    []
  )

  const stop = async (active: Take) => {
    if (!active.recording || active.startUs === undefined || !active.timer)
      return
    clearInterval(active.timer)
    active.timer = undefined
    transport.pause()
    transport.setMuted(false)
    setPhase('saving')
    const asset = await active.recording.stop().catch(() => null)
    active.recording.dispose()
    if (
      take.current !== active ||
      editorStore.state.history.present.id !== active.projectId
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
    const atUs =
      (active.heardUs ?? active.startUs) - active.recording.inputLatencyUs
    edit((project) =>
      setAudioClipVoice(
        addAudioClip(project, asset, clipId, atUs),
        clipId,
        true
      )
    )
    select({ scope: 'audio', id: clipId })
    setPhase('ready')
  }

  const fail = (active: Take, failure: Phase) => {
    if (take.current !== active) return
    clearInterval(active.timer)
    active.controller.abort()
    take.current = null
    setPhase(failure)
  }

  const follow = (active: Take) => {
    if (!transport.isPlaying()) {
      if (active.played) void stop(active)
      return
    }
    active.played = true
    const clockUs = transport.readClockUs()
    if (clockUs === active.startClockUs || active.capturedSinceMs === undefined)
      return
    const heardUs =
      clockUs - Math.round((performance.now() - active.capturedSinceMs) * 1000)
    active.heardUs = Math.max(active.heardUs ?? heardUs, heardUs)
  }

  const start = async () => {
    if (take.current) return
    const active: Take = {
      controller: new AbortController(),
      projectId: editorStore.state.history.present.id,
    }
    take.current = active
    transport.pause()
    setPhase('preparing')
    const recording = await import('./recording')
      .then(({ prepareRecording }) =>
        prepareRecording(active.controller.signal, {
          onLevel: (amplitude) => {
            if (meter.current)
              meter.current.value = Math.max(0, 1 + Math.log10(amplitude) / 3)
          },
          onEnded: () => {
            if (active.startUs === undefined) fail(active, 'failed')
            else void stop(active)
          },
        })
      )
      .catch((error: unknown) => {
        fail(
          active,
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'denied'
            : 'failed'
        )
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
      active.startClockUs = transport.readClockUs()
      transport.setMuted(mutedRef.current)
      transport.play()
      active.capturedSinceMs = recording.start()
      setPhase('recording')
      active.timer = setInterval(() => follow(active), TICK_MS)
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
              if (take.current) void stop(take.current)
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
            if (phase === 'recording') transport.setMuted(checked)
          }}
        />
        {strings.voiceOver.muteVideo}
      </label>
    </div>
  )
}
