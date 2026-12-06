import {
  addMarkers,
  audioClipEndUs,
  beatTimesOnTimeline,
  clearMarkers,
} from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { strings } from '@/i18n/strings'
import { readFile } from '@/storage/opfs'
import { edit, editorStore } from '../editor-store'
import { useToolState } from '../tools/tool-hooks'
import { playheadUs } from '../transport'
import type { BeatRequest, BeatResponse } from './detect.worker'

export function BeatsPanel() {
  const hasAudio = useToolState((state) => state.project.audioClips.length > 0)
  const hasMarkers = useToolState((state) => state.project.markers.length > 0)
  const [status, setStatus] = useState<'idle' | 'analyzing' | 'failed'>('idle')
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])

  const detect = async () => {
    const project = editorStore.state.history.present
    const atUs = playheadUs()
    const clip =
      project.audioClips.findLast(
        (item) => atUs >= item.startUs && atUs < audioClipEndUs(item)
      ) ?? project.audioClips[0]
    const asset = clip && project.assets[clip.assetId]
    if (!asset || job.current) return
    const controller = new AbortController()
    job.current = controller
    setStatus('analyzing')
    const beatsUs = await analyze(
      asset.uri,
      clip.inUs,
      clip.outUs,
      controller.signal
    ).catch(() => null)
    job.current = null
    if (controller.signal.aborted) return
    setStatus(beatsUs ? 'idle' : 'failed')
    if (!beatsUs) return
    edit((current) => {
      if (current.id !== project.id) return current
      const latest = current.audioClips.find((item) => item.id === clip.id)
      return latest
        ? addMarkers(
            current,
            beatTimesOnTimeline(latest, beatsUs).map((timeUs) => ({
              id: crypto.randomUUID(),
              timeUs,
            }))
          )
        : current
    })
  }

  const message =
    status === 'analyzing'
      ? strings.beats.analyzing
      : status === 'failed'
        ? strings.beats.failed
        : hasAudio
          ? null
          : strings.beats.noAudio
  return (
    <div className='flex flex-col gap-3'>
      <div className='flex flex-wrap gap-2'>
        <Button
          onClick={() => {
            const timeUs = playheadUs()
            edit((project) =>
              addMarkers(project, [{ id: crypto.randomUUID(), timeUs }])
            )
          }}
        >
          {strings.beats.mark}
        </Button>
        <Button
          variant='secondary'
          disabled={!hasAudio || status === 'analyzing'}
          onClick={() => void detect()}
        >
          {strings.beats.detect}
        </Button>
        <Button
          variant='ghost'
          disabled={!hasMarkers}
          onClick={() => edit(clearMarkers)}
        >
          {strings.beats.clear}
        </Button>
      </div>
      {message ? (
        <p role='status' className='text-sm text-muted-foreground'>
          {message}
        </p>
      ) : null}
    </div>
  )
}

async function analyze(
  uri: string,
  inUs: number,
  outUs: number,
  signal: AbortSignal
) {
  const file = await readFile(uri)
  signal.throwIfAborted()
  if (!file) return null
  const worker = new Worker(new URL('./detect.worker.ts', import.meta.url), {
    type: 'module',
  })
  try {
    return await new Promise<number[] | null>((resolve) => {
      signal.addEventListener('abort', () => resolve(null), { once: true })
      worker.addEventListener(
        'message',
        ({ data }: MessageEvent<BeatResponse>) =>
          resolve('beatsUs' in data ? data.beatsUs : null),
        { once: true }
      )
      worker.addEventListener('error', () => resolve(null), { once: true })
      worker.postMessage({ file, inUs, outUs } satisfies BeatRequest, [])
    })
  } finally {
    worker.terminate()
  }
}
