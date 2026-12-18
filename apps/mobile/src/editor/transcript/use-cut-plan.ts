import { planTranscriptCut } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { useToolState } from '../tools/tool-context'
import { useTranscript } from './transcript-store'
import { seconds } from './transcript-words'

export const useCutPlan = () => {
  const project = useToolState((state) => state.project)
  const analysis = useTranscript((state) => state.analysis)
  const picked = useTranscript((state) => state.picked)
  if (analysis.status !== 'ready') return null
  const plan = planTranscriptCut(
    project,
    analysis.source,
    analysis.words,
    picked
  )
  return {
    ready: plan.status === 'ready',
    summary:
      plan.status === 'ready'
        ? strings.transcript.summary(picked.size, seconds(plan.removedUs))
        : plan.status === 'empty'
          ? ''
          : strings.transcript[plan.status],
  }
}
