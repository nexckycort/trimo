import { LOUDNESS_TARGETS, type LoudnessTarget } from '@trimo/core'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  loadExportPreference,
  saveExportPreference,
} from '@/export/export-settings'
import { language, strings } from '@/i18n/strings'
import { useProject } from '../editor-store'
import { pausePlayback, playbackStore, seekPlayback } from '../playback'
import { checkProjectMix, MixInputError } from './mix-check'
import { estimateMix, type MixCheck } from './mix-measure'
import { mixPlan } from './mix-source-plan'
import { useVoiceStatus } from './use-voice-activity'

const copy = { ...strings.audioMix, ...strings.webAudioMix }
type CheckState =
  | { phase: 'reading'; key: string; progress: number }
  | { phase: 'failed'; key: string; message: string }
  | { phase: 'ready'; key: string; mix: MixCheck }

function useMixScan() {
  const project = useProject()
  const plan = useMemo(() => mixPlan(project), [project])
  const key = plan.key
  const latestKey = useRef(key)
  const active = useRef<AbortController | null>(null)
  const [check, setCheck] = useState<CheckState>()
  useLayoutEffect(() => {
    latestKey.current = key
    const subscription = playbackStore.subscribe((state) => {
      if (!active.current || !(state.playing || state.blocked)) return
      active.current.abort()
      active.current = null
      setCheck({ phase: 'failed', key, message: copy.cancelledByPlayback })
    })
    return () => {
      subscription.unsubscribe()
      if (!active.current) return
      active.current.abort()
      active.current = null
      setCheck(undefined)
    }
  }, [key])

  const cancel = () => {
    active.current?.abort()
    active.current = null
    setCheck(undefined)
  }
  const analyze = async () => {
    if (playbackStore.state.blocked) {
      setCheck({ phase: 'failed', key, message: copy.cancelledByPlayback })
      return
    }
    pausePlayback()
    const controller = new AbortController()
    active.current = controller
    setCheck({ phase: 'reading', key, progress: 0 })
    const current = () =>
      !controller.signal.aborted && latestKey.current === key
    try {
      const mix = await checkProjectMix(plan, controller.signal, (progress) => {
        if (current()) setCheck({ phase: 'reading', key, progress })
      })
      if (current()) setCheck({ phase: 'ready', key, mix })
    } catch (error) {
      if (current())
        setCheck({
          phase: 'failed',
          key,
          message:
            error instanceof MixInputError ? copy[error.reason] : copy.failed,
        })
    } finally {
      if (active.current === controller) active.current = null
    }
  }
  const stale = check?.phase === 'ready' && check.key !== key
  return {
    check: check?.key === key ? check : undefined,
    stale,
    analyze,
    cancel,
  }
}

export function AudioMixPanel() {
  const { check, stale, analyze, cancel } = useMixScan()
  const voiceStatus = useVoiceStatus()
  const [target, setTarget] = useState<LoudnessTarget>(
    () => loadExportPreference().loudness ?? 'off'
  )
  const [saveStatus, setSaveStatus] = useState('')
  const reading = check?.phase === 'reading'
  const mix = check?.phase === 'ready' ? check.mix : null

  return (
    <div className='space-y-4'>
      <p className='text-sm text-muted-foreground'>{copy.intro}</p>
      {voiceStatus === 'listening' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {copy.pendingVoice}
        </p>
      ) : voiceStatus === 'failed' ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {copy.missingVoice}
        </p>
      ) : null}
      <div className='flex flex-wrap items-center gap-2'>
        <Button
          disabled={reading || voiceStatus === 'listening'}
          onClick={() => {
            setSaveStatus('')
            void analyze()
          }}
        >
          {mix ? copy.recheck : copy.check}
        </Button>
        {reading ? (
          <Button variant='secondary' onClick={cancel}>
            {strings.common.cancel}
          </Button>
        ) : null}
      </div>
      {reading ? (
        <div className='space-y-1'>
          <p role='status' className='text-sm'>
            {copy.progress(check.progress)}
          </p>
          <progress
            className='w-full accent-primary'
            aria-label={copy.title}
            max={100}
            value={check.progress}
          />
        </div>
      ) : stale ? (
        <p role='status' className='text-sm'>
          {copy.stale}
        </p>
      ) : check?.phase === 'failed' ? (
        <p role='status' className='text-sm'>
          {check.message}
        </p>
      ) : null}
      {mix ? (
        <MixResult
          mix={mix}
          target={target}
          select={(next) => {
            setTarget(next)
            setSaveStatus('')
          }}
          saveTarget={() => {
            const saved = saveExportPreference({
              ...loadExportPreference(),
              loudness: target,
            })
            setSaveStatus(saved ? copy.applied : copy.notSaved)
          }}
          saveStatus={saveStatus}
        />
      ) : null}
    </div>
  )
}

function MixResult({
  mix,
  target,
  select,
  saveTarget,
  saveStatus,
}: {
  mix: MixCheck
  target: LoudnessTarget
  select: (target: LoudnessTarget) => void
  saveTarget: () => void
  saveStatus: string
}) {
  const estimate = estimateMix(mix, target)
  if (mix.truePeakDbtp === null)
    return (
      <p role='status' className='text-sm'>
        {copy.silent}
      </p>
    )
  return (
    <>
      <section
        className='rounded-md border bg-muted/40 p-3'
        aria-label={copy.current}
      >
        <h3 className='mb-2 text-sm font-semibold'>{copy.current}</h3>
        <Measurements integrated={mix.integratedLufs} peak={mix.truePeakDbtp} />
        {mix.loudnessRangeLu !== null ? (
          <p className='mt-2 text-xs text-muted-foreground'>
            {copy.range}: {level(mix.loudnessRangeLu, 'LU')}
          </p>
        ) : null}
        {mix.integratedLufs === null ? (
          <p className='mt-2 text-xs text-muted-foreground'>
            {copy.noLoudness}
          </p>
        ) : null}
      </section>
      <section className='space-y-2'>
        <label className='block space-y-1 text-sm'>
          <span className='font-semibold'>{copy.target}</span>
          <select
            value={target}
            onChange={(event) => {
              const next = LOUDNESS_TARGETS.find(
                (item) => item === event.target.value
              )
              if (next) select(next)
            }}
            className='w-full rounded border bg-background px-2 py-1.5'
          >
            {LOUDNESS_TARGETS.map((key) => (
              <option key={key} value={key}>
                {strings.webExport.loudnessOptions[key]}
              </option>
            ))}
          </select>
        </label>
        {target !== 'off' && mix.integratedLufs !== null ? (
          <>
            <h3 className='text-sm font-semibold'>{copy.estimate}</h3>
            <Measurements
              integrated={estimate.integratedLufs}
              peak={estimate.truePeakDbtp}
            />
            <p className='text-xs text-muted-foreground'>
              {copy.gain}: {level(estimate.gainDb, 'dB', true)}.{' '}
              {copy.beforeEncoding}
            </p>
            {estimate.limitedByPeak ? (
              <p className='text-xs'>{copy.peakLimit}</p>
            ) : null}
          </>
        ) : null}
        <Button variant='secondary' size='sm' onClick={saveTarget}>
          {copy.apply}
        </Button>
        {saveStatus ? (
          <p role='status' className='text-xs'>
            {saveStatus}
          </p>
        ) : null}
      </section>
      {mix.loudRegions.length > 0 ? (
        <section>
          <h3 className='text-sm font-semibold'>{copy.regions}</h3>
          <p className='mb-2 text-xs text-muted-foreground'>
            {copy.regionHint}
          </p>
          <ol className='space-y-1'>
            {mix.loudRegions.map((region) => (
              <li key={region.startUs}>
                <Button
                  className='w-full justify-between font-mono'
                  variant='ghost'
                  size='sm'
                  onClick={() => {
                    pausePlayback()
                    seekPlayback(region.loudestAtUs)
                  }}
                >
                  <span>{timecode(region.loudestAtUs)}</span>
                  <span>{level(region.momentaryLufs, 'LUFS')}</span>
                </Button>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  )
}

function Measurements({
  integrated,
  peak,
}: {
  integrated: number | null
  peak: number | null
}) {
  return (
    <dl className='grid grid-cols-2 gap-2 text-sm'>
      <div>
        <dt className='text-xs text-muted-foreground'>{copy.integrated}</dt>
        <dd className='font-mono'>{level(integrated, 'LUFS')}</dd>
      </div>
      <div>
        <dt className='text-xs text-muted-foreground'>{copy.peak}</dt>
        <dd className='font-mono'>{level(peak, 'dBTP')}</dd>
      </div>
    </dl>
  )
}

const numberOptions = { minimumFractionDigits: 1, maximumFractionDigits: 1 }
const number = new Intl.NumberFormat(language, numberOptions)
const signed = new Intl.NumberFormat(language, {
  ...numberOptions,
  signDisplay: 'exceptZero',
})
const level = (value: number | null, unit: string, sign = false) =>
  value === null ? '—' : `${(sign ? signed : number).format(value)} ${unit}`

const timecode = (us: number) => {
  const centiseconds = Math.floor(us / 10_000)
  const m = Math.floor(centiseconds / 6000)
  const s = Math.floor(centiseconds / 100) % 60
  const cs = centiseconds % 100
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`
}
