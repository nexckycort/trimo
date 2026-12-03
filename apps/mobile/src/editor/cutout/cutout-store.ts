import {
  type Asset,
  applyCutout,
  canCutout,
  cutoutSource,
  type Project,
} from '@trimo/core'
import { Directory, File, Paths } from 'expo-file-system'
import { makeMutable } from 'react-native-reanimated'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { backgroundJobs } from '@/lib/job-queue'
import { useEditor } from '../editor-store'
import { useProxies } from '../proxy-store'
import { type CutoutProblem, cutoutProblemOf } from './cutout-problems'

type CutoutState = {
  pending: readonly string[]
  problem: CutoutProblem | null
  problemOpen: boolean
}

type Edit = (change: (project: Project) => Project) => void

export const useCutouts = create<CutoutState>()(() => ({
  pending: [],
  problem: null,
  problemOpen: false,
}))

export const cutoutProgress = makeMutable<Readonly<Record<string, number>>>({})

let running: { overlayId: string; key: string } | null = null
const offered = new Set<string>()

export const offerCutout = (overlayId: string, edit: Edit) => {
  if (offered.has(overlayId)) return
  offered.add(overlayId)
  startCutout(overlayId, edit)
}

export const startCutout = (overlayId: string, edit: Edit) => {
  const project = useEditor.getState().history.present
  const overlay = project.overlays.find((item) => item.id === overlayId)
  const source = overlay && cutoutSource(project, overlay)
  if (!overlay || !source || useCutouts.getState().pending.includes(overlayId))
    return
  if (!canCutout(project, overlay)) {
    report('tooLong')
    return
  }
  useCutouts.setState((state) => ({ pending: [...state.pending, overlayId] }))
  setProgress(overlayId, 0)
  void backgroundJobs.run('user', () =>
    run(overlayId, project.id, source, edit)
  )
}

export const cancelCutout = (overlayId: string) => {
  if (running?.overlayId === overlayId) void TrimoEngine.cancelCutout()
  finish(overlayId)
}

export const cancelAllCutouts = () =>
  useCutouts.getState().pending.forEach(cancelCutout)

const run = async (
  overlayId: string,
  projectId: string,
  source: NonNullable<ReturnType<typeof cutoutSource>>,
  edit: Edit
) => {
  if (!useCutouts.getState().pending.includes(overlayId)) return
  running = { overlayId, key: source.key }
  const kind = source.asset.kind === 'image' ? 'image' : 'video'
  const dir = new Directory(Paths.document, 'media')
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const result = await TrimoEngine.createCutout(
    useProxies.getState().uris[source.asset.id] ?? source.asset.uri,
    kind,
    source.range.inUs,
    source.range.outUs,
    source.key,
    new File(dir, `${source.key}.${kind === 'image' ? 'png' : 'mp4'}`).uri
  ).then(
    (matte) => ({ matte, problem: null }),
    (error: unknown) => ({ matte: null, problem: cutoutProblemOf(error) })
  )
  running = null
  const wanted = useCutouts.getState().pending.includes(overlayId)
  finish(overlayId)
  if (!wanted) return
  if (result.problem) report(result.problem)
  if (!result.matte) return
  const matte: Asset = {
    id: source.key,
    uri: result.matte.uri,
    kind,
    durationUs: source.range.outUs - source.range.inUs,
    width: result.matte.width,
    height: result.matte.height,
  }
  edit((current) =>
    current.id === projectId
      ? applyCutout(current, overlayId, matte, source.range)
      : current
  )
}

const finish = (overlayId: string) => {
  useCutouts.setState((state) => ({
    pending: state.pending.filter((id) => id !== overlayId),
  }))
  cutoutProgress.set(
    Object.fromEntries(
      Object.entries(cutoutProgress.get()).filter(([id]) => id !== overlayId)
    )
  )
}

const report = (problem: CutoutProblem) =>
  useCutouts.setState({ problem, problemOpen: true })

const setProgress = (overlayId: string, progress: number) =>
  cutoutProgress.set({ ...cutoutProgress.get(), [overlayId]: progress })

TrimoEngine.addListener('onCutoutProgress', (event) => {
  if (running?.key === event.key) setProgress(running.overlayId, event.progress)
})
