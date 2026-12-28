import {
  cutTranscript,
  fillerWord,
  planTranscriptCut,
  sameTranscriptSource,
  timedTranscript,
  toggleTranscriptSelection,
  type TranscriptWord,
} from '@trimo/core'
import { randomUUID } from 'expo-crypto'
import { makeMutable } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { toast } from '@/components/ui/toast-store'
import { strings } from '@/i18n/strings'
import { captionProblemOf } from '../captions/caption-locales'
import { useCaptions } from '../captions/captions-store'
import { recognizeStoredSpeech } from '../captions/speech-store'
import { getToolState } from '../tools/tool-store'
import type { ToolContextValue } from '../tools/types'
import { fillerLanguage } from './transcript-words'

export type TranscriptIdentity = Parameters<typeof timedTranscript>[1]

export type ReadyTranscript = {
  status: 'ready'
  source: TranscriptIdentity
  words: TranscriptWord[]
  fillers: number[]
}

type Analysis =
  | { status: 'idle' | 'working' | 'failed' | 'empty' | 'cancelled' }
  | ReadyTranscript

type TranscriptState = {
  analysis: Analysis
  picked: ReadonlySet<number>
  anchor: number | null
  review: boolean
}

const fresh = (analysis: Analysis): TranscriptState => ({
  analysis,
  picked: new Set(),
  anchor: null,
  review: false,
})

export const useTranscript = create<TranscriptState>()(() =>
  fresh({ status: 'idle' })
)

export const transcriptProgress = makeMutable(0)

let run = 0

export const startTranscript = async (
  source: TranscriptIdentity,
  locale: string
) => {
  if (
    useCaptions.getState().running ||
    useTranscript.getState().analysis.status === 'working'
  )
    return
  const shown = useTranscript.getState().analysis
  const again =
    shown.status === 'ready' && sameTranscriptSource(shown.source, source)
  const id = ++run
  useTranscript.setState(fresh({ status: 'working' }))
  transcriptProgress.set(0)
  const allowed = await TrimoEngine.requestSpeechPermission().catch(() => false)
  if (id !== run) return
  if (!allowed) {
    useCaptions.setState({ problem: 'permission', problemOpen: true })
    useTranscript.setState(fresh({ status: 'idle' }))
    return
  }
  const subscription = TrimoEngine.addListener('onCaptionProgress', (event) =>
    transcriptProgress.set(event.progress)
  )
  const result = await recognizeStoredSpeech(
    [source],
    locale,
    'transcript',
    again
  ).then(
    (segments) => ({ failed: false as const, segments }),
    (error: unknown) => ({ failed: true as const, error })
  )
  subscription.remove()
  if (id !== run) return
  if (result.failed) {
    const problem = captionProblemOf(result.error)
    if (problem && problem !== 'failed')
      useCaptions.setState({ problem, problemOpen: true })
    useTranscript.setState(
      fresh({
        status:
          problem === null
            ? 'cancelled'
            : problem === 'failed'
              ? 'failed'
              : 'idle',
      })
    )
    return
  }
  const words = timedTranscript(result.segments, source)
  if (!words.some((word) => word.timed)) {
    useTranscript.setState(fresh({ status: 'empty' }))
    return
  }
  const language = fillerLanguage(locale)
  useTranscript.setState(
    fresh({
      status: 'ready',
      source,
      words,
      fillers: words.flatMap((word, index) =>
        word.timed && fillerWord(word.text, language) ? [index] : []
      ),
    })
  )
}

export const cancelTranscript = () => {
  if (useTranscript.getState().analysis.status !== 'working') return
  run++
  useTranscript.setState(fresh({ status: 'cancelled' }))
  void TrimoEngine.cancelTranscription()
}

export const resetTranscript = () =>
  useTranscript.setState(fresh({ status: 'idle' }))

export const toggleWord = (index: number, extend: boolean) => {
  const { analysis, picked, anchor } = useTranscript.getState()
  if (analysis.status !== 'ready' || !analysis.words[index]?.timed) return
  useTranscript.setState({
    picked: toggleTranscriptSelection(
      analysis.words,
      picked,
      anchor,
      index,
      extend
    ),
    anchor: extend && anchor !== null ? anchor : index,
  })
}

export const pickFillers = () => {
  const { analysis, picked } = useTranscript.getState()
  if (analysis.status !== 'ready') return
  useTranscript.setState({
    picked: new Set([...picked, ...analysis.fillers]),
    anchor: null,
  })
}

export const clearPicked = () =>
  useTranscript.setState({ picked: new Set(), anchor: null })

export const setTranscriptReview = (review: boolean) =>
  useTranscript.setState({ review })

export const applyTranscriptCut = async (tool: ToolContextValue) => {
  const { analysis, picked } = useTranscript.getState()
  if (analysis.status !== 'ready') return
  await tool.pause()
  const current = getToolState().project
  const plan = planTranscriptCut(
    current,
    analysis.source,
    analysis.words,
    picked
  )
  const next = cutTranscript(
    current,
    analysis.source,
    analysis.words,
    picked,
    randomUUID
  )
  if (plan.status !== 'ready' || next === current) {
    setTranscriptReview(false)
    toast(strings.transcript.stale)
    return
  }
  tool.edit(() => next)
  tool.seek(plan.ranges[0]!.startUs)
  resetTranscript()
  toast(strings.transcript.done)
}
