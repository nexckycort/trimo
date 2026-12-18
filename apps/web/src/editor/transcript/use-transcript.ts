import { fillerWord, timedTranscript, type TranscriptWord } from '@trimo/core'
import { useEffect, useRef, useState } from 'react'
import { readFile } from '@/storage/opfs'
import { runWhisper, type WhisperJob } from '../captions/whisper-client'
import type {
  CaptionLanguage,
  WhisperDevice,
} from '../captions/whisper-protocol'
import { pausePlayback } from '../playback'

type Identity = Parameters<typeof timedTranscript>[1]
type Task = { controller: AbortController; job?: WhisperJob }

export type ReadyTranscript = {
  status: 'ready'
  source: Identity
  words: TranscriptWord[]
  fillers: number[]
}

type Analysis =
  | { status: 'idle' | 'failed' | 'empty' | 'cancelled' }
  | { status: 'working'; progress: number }
  | ReadyTranscript

export const useTranscript = () => {
  const [analysis, setAnalysis] = useState<Analysis>({ status: 'idle' })
  const task = useRef<Task | null>(null)

  const reset = () => setAnalysis({ status: 'idle' })
  const cancel = () => {
    cancelTask(task.current)
    task.current = null
    setAnalysis({ status: 'cancelled' })
  }

  useEffect(() => () => cancelTask(task.current), [])

  const start = async (
    source: Identity,
    language: CaptionLanguage,
    device: WhisperDevice
  ) => {
    if (task.current) return
    pausePlayback()
    const controller = new AbortController()
    const current: Task = { controller }
    task.current = current
    setAnalysis({ status: 'working', progress: 0 })
    try {
      const file = await readFile(source.uri).catch(() => null)
      if (controller.signal.aborted) return
      if (!file) {
        setAnalysis({ status: 'failed' })
        return
      }
      current.job = runWhisper(
        {
          type: 'transcribe',
          device,
          language,
          sources: [
            {
              file,
              inUs: source.inUs,
              outUs: source.outUs,
              offsetUs: source.offsetUs,
            },
          ],
          exactWordEnds: true,
        },
        (progress) => {
          if (!controller.signal.aborted)
            setAnalysis({ status: 'working', progress })
        }
      )
      const reply = await current.job.result
      if (controller.signal.aborted) return
      if (reply.type !== 'transcribed') {
        setAnalysis({ status: 'failed' })
        return
      }
      const words = timedTranscript(reply.segments, source)
      if (!words.some((word) => word.timed)) {
        setAnalysis({ status: 'empty' })
        return
      }
      const fillers = words.flatMap((word, index) =>
        word.timed && fillerWord(word.text, language) ? [index] : []
      )
      setAnalysis({ status: 'ready', source, words, fillers })
    } finally {
      if (task.current === current) task.current = null
    }
  }

  return { analysis, start, reset, cancel }
}

const cancelTask = (task: Task | null) => {
  task?.controller.abort()
  task?.job?.cancel()
}
