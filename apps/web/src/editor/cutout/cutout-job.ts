import { applyCutout, canCutout, cutoutSource } from '@trimo/core'
import { toast } from 'sonner'
import { strings } from '@/i18n/strings'
import { mediaStore } from '@/media/media-store'
import {
  isCancelled,
  isDerivedJobRunning,
  originalFile,
  runDerivedJob,
} from '../derived-jobs'
import { edit, editorStore } from '../editor-store'

type CutoutProblem = keyof typeof strings.cutout.problems

const offered = new Set<string>()

export const offerCutout = (overlayId: string) => {
  if (offered.has(overlayId)) return
  offered.add(overlayId)
  void startCutout(overlayId)
}

export const startCutout = async (overlayId: string) => {
  const project = editorStore.state.history.present
  const overlay = project.overlays.find((item) => item.id === overlayId)
  const source = overlay && cutoutSource(project, overlay)
  if (!overlay || !source || isDerivedJobRunning(overlayId)) return
  if (!canCutout(project, overlay)) {
    report('tooLong')
    return
  }
  const engine = await import('@trimo/web-engine')
  const matte = await runDerivedJob(overlayId, async (signal, onProgress) => {
    const file = await originalFile(source.asset)
    if (!file) throw new Error(`Missing media ${source.asset.uri}`)
    const proxy = mediaStore.state.proxies[source.asset.id]
    return engine.createCutoutMatte({
      assetId: source.asset.id,
      inUs: source.range.inUs,
      outUs: source.range.outUs,
      kind: source.asset.kind === 'image' ? 'image' : 'video',
      source: file,
      ...(proxy && { proxy }),
      signal,
      onProgress,
    })
  }).catch((error: unknown) => {
    if (!isCancelled(error))
      report(engine.isNoPersonError(error) ? 'noPerson' : 'failed')
    return null
  })
  if (!matte) return
  edit((current) =>
    current.id === project.id
      ? applyCutout(current, overlayId, matte, source.range)
      : current
  )
}

const report = (problem: CutoutProblem) =>
  toast.error(strings.cutout.problems[problem].title, {
    description: strings.cutout.problems[problem].description,
  })
