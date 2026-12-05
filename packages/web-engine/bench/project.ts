import {
  clipAtTime,
  commit,
  createHistory,
  createProject,
  deleteClip,
  type EngineTimeline,
  type History,
  insertClips,
  type Project,
  splitClip,
  toEngineTimeline,
  undo,
} from '@trimo/core'
import { TIMINGS, UNDERRUNS } from '@trimo/web-audio/probe'
import { CONTEXT_FRAME, RENDERED_FRAME } from '@trimo/web-audio/transport'
import { createEngine, createProxy, type FrameEvent } from '../src/index.ts'
import { cutIndexAt, planCuts, sourceTimeAt } from '../src/scheduling.ts'
import {
  distribution,
  measureMemory,
  mountCanvas,
  nextAnimation,
  round,
  sleep,
  watchFrames,
} from './harness.ts'
import { durationUs, fps, loadFixture } from './media.ts'

const CLIPS = 10
const CLIP_US = 3_000_000
const FRAME_US = 1_000_000 / fps

type Step = [
  string,
  (history: History<Project>, atUs: number) => History<Project>,
]

const edit =
  (change: (project: Project, atUs: number) => Project) =>
  (history: History<Project>, atUs: number) =>
    commit(history, change(history.present, atUs))

const steps: Step[] = [
  [
    'split under the playhead',
    edit((project, atUs) => splitClip(project, atUs + 200_000, `s${atUs}`)),
  ],
  [
    'delete the next clip',
    edit((project, atUs) => {
      const playing = clipAtTime(project, atUs)
      const index = project.clips.findIndex((clip) => clip.id === playing?.id)
      const next = project.clips[index + 1]
      return next ? deleteClip(project, next.id) : project
    }),
  ],
  ['undo', undo],
  [
    'delete the clip under the playhead',
    edit((project, atUs) => {
      const playing = clipAtTime(project, atUs)
      return playing ? deleteClip(project, playing.id) : project
    }),
  ],
  ['undo', undo],
]

const copy = (blob: Blob) => new Blob([blob], { type: blob.type })

const buildProject = (): Project => {
  const project = insertClips(
    createProject({ id: 'bench-project', name: 'Bench project', now: 0 }),
    Array.from({ length: CLIPS }, (_, index) => ({
      clipId: `clip-${index}`,
      asset: {
        id: `asset-${index}`,
        uri: `media-${index}`,
        kind: 'video' as const,
        width: 1920,
        height: 1080,
        durationUs,
      },
    })),
    0
  )
  return {
    ...project,
    clips: project.clips.map((clip, index) => ({
      ...clip,
      inUs: (index % 4) * 2_000_000,
      outUs: (index % 4) * 2_000_000 + CLIP_US,
    })),
  }
}

const shows = (timeline: EngineTimeline) => {
  const cuts = planCuts(timeline.segments)
  return (frame: FrameEvent) => {
    const index = cutIndexAt(cuts, frame.timeUs)
    const cut = cuts[index]
    if (!cut || frame.sourceTimeUs === null || frame.clipIndex !== index)
      return false
    const lagUs = sourceTimeAt(cut, frame.timeUs) - frame.sourceTimeUs
    return lagUs >= -1_000 && lagUs < FRAME_US + 1_000
  }
}

export const benchmarkProject = async (proxies: boolean) => {
  const fixture = await loadFixture(1920, 1080, true)
  const proxy = proxies ? await createProxy('bench-project', fixture) : null
  const sources = Object.fromEntries(
    Array.from({ length: CLIPS }, (_, index) => [
      `media-${index}`,
      proxy ? { original: copy(fixture), proxy: copy(proxy) } : copy(fixture),
    ])
  )
  const metrics = new Int32Array(
    new SharedArrayBuffer((TIMINGS + 1) * Int32Array.BYTES_PER_ELEMENT)
  )
  const audioClock = new Int32Array(new SharedArrayBuffer(8))
  let audio: { context: AudioContext; transport: Int32Array } | undefined
  const engine = createEngine(mountCanvas(960, 540), {
    audioProbe: { clock: audioClock, metrics },
    onAudio: (ready) => {
      audio = ready
    },
  })
  const frames = watchFrames(engine)
  try {
    let history = createHistory(buildProject())
    const firstTimeline = toEngineTimeline(history.present)
    const open = await frames.measure(
      () => engine.setTimeline(firstTimeline, sources),
      shows(firstTimeline)
    )
    const playStart = await frames.measure(
      () => engine.play(),
      (frame) => frame.timeUs > 0
    )
    const offsets: number[] = []
    const stopSync = frames.listen((frame) => {
      if (!audio || frame.timeUs < 1_000_000) return
      offsets.push(audibleOffsetMs(audio, frame))
    })
    while (engine.readTime() < 6_000_000) {
      if (frames.error) throw frames.error
      // oxlint-disable-next-line eslint/no-await-in-loop -- Observe the clock once per animation frame.
      await nextAnimation()
    }
    stopSync()
    const steadyUnderruns = Atomics.load(metrics, UNDERRUNS)

    let lastSubmit = 0
    let longestGapMs = 0
    let blankFrames = 0
    const stopGaps = frames.listen((frame) => {
      if (lastSubmit)
        longestGapMs = Math.max(longestGapMs, frame.submittedAtMs - lastSubmit)
      lastSubmit = frame.submittedAtMs
      if (frame.sourceTimeUs === null) blankFrames++
    })
    const edits: { edit: string; ms: number }[] = []
    for (const [name, apply] of [...steps, ...steps]) {
      history = apply(history, engine.readTime())
      const timeline = toEngineTimeline(history.present)
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each edit must show its frame before the next one.
      const result = await frames.measure(
        () => engine.setTimeline(timeline, sources),
        shows(timeline)
      )
      edits.push({ edit: name, ms: round(result.ms) })
      // oxlint-disable-next-line eslint/no-await-in-loop -- Let playback settle between edits.
      await sleep(700)
    }
    stopGaps()
    const stats = await engine.stats()
    const memoryBytes = await measureMemory()
    const browserPssBytes = (await window.sampleBrowserMemory?.()) ?? null
    engine.pause()
    if (frames.error) throw frames.error
    return {
      openMs: round(open.ms),
      playStartMs: round(playStart.ms),
      outputLatencyMs: audio && round(audio.context.outputLatency * 1000),
      baseLatencyMs: audio && round(audio.context.baseLatency * 1000),
      avOffsetMs: {
        mean: round(offsets.reduce((a, b) => a + b, 0) / offsets.length),
        ...distribution(offsets.map(Math.abs)),
        samples: offsets.length,
      },
      steadyUnderruns,
      editToFrameMs: distribution(edits.map((entry) => entry.ms)),
      edits,
      editUnderruns: Atomics.load(metrics, UNDERRUNS) - steadyUnderruns,
      longestFrameGapDuringEditsMs: round(longestGapMs),
      blankFramesDuringEdits: blankFrames,
      stats,
      gpuEstimateBytes: stats.frameBytes + stats.imageBytes + stats.canvasBytes,
      memoryBytes,
      browserPssBytes,
    }
  } finally {
    await engine.dispose()
  }
}

const audibleOffsetMs = (
  audio: { context: AudioContext; transport: Int32Array },
  frame: FrameEvent
) => {
  const output = audio.context.getOutputTimestamp()
  const rate = audio.context.sampleRate
  const contextToTimeline =
    Atomics.load(audio.transport, RENDERED_FRAME) -
    Atomics.load(audio.transport, CONTEXT_FRAME)
  const audibleSeconds =
    (output.contextTime ?? 0) +
    (frame.submittedAtMs -
      performance.timeOrigin -
      (output.performanceTime ?? 0)) /
      1000
  const audibleUs = ((audibleSeconds * rate + contextToTimeline) / rate) * 1e6
  return (frame.timeUs - audibleUs) / 1000
}
