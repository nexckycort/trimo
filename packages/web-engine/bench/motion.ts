import { decodeMotionTrack } from '@trimo/core'
import { analyzeMotion } from '../src/motion/index.ts'

const runMotionBenchmark = async (name: string) => {
  const source = await (await fetch(`/${name}`)).blob()
  const assetId = `bench-${crypto.randomUUID()}`
  const updates: number[] = []
  const started = performance.now()
  await analyzeMotion({
    assetId,
    source,
    onProgress: (progress) => updates.push(progress),
  })
  const analysisMs = performance.now() - started
  const root = await navigator.storage.getDirectory()
  const folder = await root.getDirectoryHandle('proxies')
  const file = await (
    await folder.getFileHandle(`${assetId}.motion.json`)
  ).getFile()
  const track = decodeMotionTrack(await file.text())
  if (!track) throw new Error('The analyzer wrote an invalid motion track')
  await folder.removeEntry(`${assetId}.motion.json`)
  return { analysisMs, progressEvents: updates.length, track }
}

declare global {
  interface Window {
    runMotionBenchmark: typeof runMotionBenchmark
  }
}

window.runMotionBenchmark = runMotionBenchmark
