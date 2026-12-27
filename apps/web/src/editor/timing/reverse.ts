import { canReverse, reverseClip, unreverseClip } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { reportError } from '@/nexo/nexo'
import {
  cancelDerivedJob,
  derivedJobs,
  isCancelled,
  isDerivedJobRunning,
  originalFile,
  runDerivedJob,
} from '../derived-jobs'
import { selectedClipOf } from '../tools/selected'
import type { ToolPressContext } from '../tools/types'

export const toggleReverse = async (
  context: ToolPressContext,
  cancel?: AbortSignal
) => {
  cancel?.throwIfAborted()
  const clip = selectedClipOf(context)
  const source = clip && context.project.assets[clip.assetId]
  if (!clip || !source || isDerivedJobRunning(clip.id)) return
  if (clip.reversed) {
    context.edit((current) => unreverseClip(current, clip.id))
    return
  }
  if (!canReverse(context.project, clip)) {
    toast.error(strings.timing.reverseTooLong)
    return
  }
  context.pause()
  const toastId = toast.loading(strings.webTools.reversing(0), {
    action: {
      label: strings.common.cancel,
      onClick: () => cancelDerivedJob(clip.id),
    },
  })
  const shown = derivedJobs.subscribe((jobs) => {
    const progress = jobs[clip.id]
    if (progress !== undefined)
      toast.loading(strings.webTools.reversing(Math.round(progress * 100)), {
        id: toastId,
      })
  })
  const reversed = await runDerivedJob(clip.id, async (signal, onProgress) => {
    const file = await originalFile(source)
    if (!file) throw new Error(`Missing media ${source.uri}`)
    const { createReversedMedia } = await import('@trimo/web-engine')
    return createReversedMedia({
      assetId: source.id,
      inUs: clip.inUs,
      outUs: clip.outUs,
      source: file,
      signal: cancel ? AbortSignal.any([signal, cancel]) : signal,
      onProgress,
    })
  }).catch((error: unknown) => {
    if (isCancelled(error) || cancel?.aborted) return null
    reportError(error, { area: 'reverse' })
    return undefined
  })
  shown.unsubscribe()
  if (reversed === null) {
    toast.dismiss(toastId)
    return
  }
  if (!reversed) {
    toast.error(strings.timing.reverseFailed, { id: toastId })
    return
  }
  toast.dismiss(toastId)
  cancel?.throwIfAborted()
  context.edit((current) =>
    current.id === context.project.id
      ? reverseClip(current, clip.id, reversed, {
          inUs: clip.inUs,
          outUs: clip.outUs,
        })
      : current
  )
}
