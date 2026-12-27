import { strictEqual } from 'node:assert'
import { clipEdgeNearUs } from '../../apps/mobile/src/editor/timeline/geometry.ts'

const scan: typeof clipEdgeNearUs = (timeUs, clips, thresholdUs) => {
  const edgeUs = clips.reduce((bestUs, clip) => {
    const nearUs =
      Math.abs(clip.startUs - timeUs) <= Math.abs(clip.endUs - timeUs)
        ? clip.startUs
        : clip.endUs
    return Math.abs(nearUs - timeUs) < Math.abs(bestUs - timeUs)
      ? nearUs
      : bestUs
  }, Infinity)
  return Math.abs(edgeUs - timeUs) <= thresholdUs ? edgeUs : null
}

for (const count of [5, 100, 1000, 10000]) {
  const clips = Array.from({ length: count }, (_, i) => ({
    startUs: i * 1_000_000,
    endUs: (i + 1) * 1_000_000 + (i % 3) * 100_000,
  }))
  const samples = Array.from(
    { length: 1200 },
    (_, i) => (i * 10472901) % (count * 1_000_000)
  )
  const expected = samples.map((time) => scan(time, clips, 150_000))
  const measure = (lookup: typeof scan) => {
    const start = performance.now()
    samples.forEach((time, index) =>
      strictEqual(lookup(time, clips, 150_000), expected[index])
    )
    return performance.now() - start
  }
  const times = Array.from({ length: 21 }, (_, index) =>
    index % 2 === 0
      ? { scan: measure(scan), indexed: measure(clipEdgeNearUs) }
      : { indexed: measure(clipEdgeNearUs), scan: measure(scan) }
  ).slice(6)
  const median = (key: 'scan' | 'indexed') =>
    times.map((time) => time[key]).sort((a, b) => a - b)[7]
  console.log({
    clips: count,
    lookups: samples.length,
    scanMs: median('scan'),
    indexedMs: median('indexed'),
  })
}
