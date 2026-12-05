import wasmUrl from '../dist/rust/wasm32-unknown-unknown/release/trimo_audio_mixer.wasm?url'
import { createAudioEngine } from '../src/index.ts'
import {
  QUANTA,
  SIGNAL_EPOCH,
  SIGNAL_US,
  TIMINGS,
  UNDERRUNS,
} from '../src/probe.ts'
import { benchTimeline, makeTone, RATE } from './media.ts'

const waitFor = (check: () => boolean) =>
  new Promise<void>((resolve, reject) => {
    const start = performance.now()
    const id = setInterval(() => {
      try {
        if (!check() && performance.now() - start < 10_000) return
        clearInterval(id)
        if (check()) return resolve()
        reject(new Error('Timed out waiting for audio'))
      } catch (error) {
        clearInterval(id)
        reject(error)
      }
    }, 8)
  })

const tone = makeTone()
const wasm = fetch(wasmUrl).then((response) =>
  WebAssembly.compileStreaming(response)
)
const busy = () => {
  const start = performance.now()
  while (performance.now() - start < 50) {
    Math.sqrt(start)
  }
}

async function run(
  mixer: 'ts' | 'wasm',
  sources: number,
  seconds: number,
  speed = 1
) {
  const clockWorker = new Worker(
    new URL('./clock.worker.ts', import.meta.url),
    { type: 'module' }
  )
  const clock = new Int32Array(new SharedArrayBuffer(8))
  const metrics = new Int32Array(
    new SharedArrayBuffer((TIMINGS + Math.ceil((RATE * seconds) / 128)) * 4)
  )
  Atomics.store(clock, 1, 1)
  clockWorker.postMessage({ clock, origin: performance.timeOrigin }, [])
  let failure: string | undefined
  const engine = await createAudioEngine({
    ...(mixer === 'wasm' && { mixerWasm: await wasm }),
    probe: { clock, metrics },
    onDecodeError: (error) => {
      failure = error.message
    },
  })
  const uri = await tone
  const check = (predicate: () => boolean) =>
    waitFor(() => {
      if (failure) throw new Error(failure)
      return predicate()
    })
  const status = document.querySelector('output')
  if (status)
    status.value = `${mixer}, ${sources} sources, ${seconds} seconds, ${speed}×`
  let longTasks = 0
  const busyTasks = setInterval(() => {
    busy()
    longTasks++
  }, 200)
  try {
    await check(() => Atomics.load(clock, 0) > 0)
    engine.setTimeline(benchTimeline(uri, sources, seconds, speed))
    const playTime = Atomics.load(clock, 0)
    await engine.play(0)
    await check(() => Atomics.load(metrics, SIGNAL_EPOCH) > 0)
    const playMs = (Atomics.load(metrics, SIGNAL_US) - playTime) / 1000
    await new Promise<void>((resolve) =>
      setTimeout(resolve, seconds * 1000 - 500)
    )
    await check(() => engine.currentTimeUs === seconds * 1_000_000)

    const playbackLongTasks = longTasks
    const underruns = Atomics.load(metrics, UNDERRUNS)
    const quanta = Atomics.load(metrics, QUANTA)
    const sorted = metrics.slice(TIMINGS, TIMINGS + quanta).sort()
    const seekEpoch = Atomics.load(metrics, SIGNAL_EPOCH)
    const seekTime = Atomics.load(clock, 0)
    engine.seek(seconds * 450_000)
    await check(() => Atomics.load(metrics, SIGNAL_EPOCH) > seekEpoch)
    const seekMs = (Atomics.load(metrics, SIGNAL_US) - seekTime) / 1000
    engine.pause()
    await new Promise<void>((resolve) => setTimeout(resolve, 30))
    const pausedAt = engine.currentTimeUs
    await new Promise<void>((resolve) => setTimeout(resolve, 30))
    if (engine.currentTimeUs !== pausedAt)
      throw new Error('Audio clock moved while paused')
    return {
      mixer,
      sources,
      speed,
      quanta,
      underruns,
      playMs,
      seekMs,
      longTasks: playbackLongTasks,
      quantumUs: {
        p50: sorted[Math.floor(sorted.length * 0.5)],
        p99: sorted[Math.floor(sorted.length * 0.99)],
        max: sorted.at(-1),
      },
    }
  } finally {
    clearInterval(busyTasks)
    Atomics.store(clock, 1, 0)
    clockWorker.terminate()
    await engine.dispose()
  }
}

declare global {
  interface Window {
    runAudioBench: typeof run
    stretchBenchmark: () => Promise<unknown>
  }
}
window.runAudioBench = run

window.stretchBenchmark = () =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./stretch.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.addEventListener(
      'message',
      (event: MessageEvent<unknown>) => {
        worker.terminate()
        resolve(event.data)
      },
      { once: true }
    )
    worker.addEventListener(
      'error',
      (error) => {
        worker.terminate()
        reject(new Error(error.message))
      },
      { once: true }
    )
  })
