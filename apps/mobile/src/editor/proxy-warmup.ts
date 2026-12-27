import type { Asset } from '@trimo/core'
import type { createJobQueue } from '@/lib/job-queue'

const MAX_WARMUP_US = 10_000_000

export const nextWarmupVideo = (
  first: Asset | undefined,
  second: Asset | undefined
) =>
  first?.kind === 'video' &&
  first.durationUs > 0 &&
  second?.kind === 'video' &&
  first.durationUs + second.durationUs <= MAX_WARMUP_US
    ? second
    : undefined

export const createProxyWarmup = (
  queue: ReturnType<typeof createJobQueue>,
  generate: (asset: Asset) => Promise<string | null>,
  remove: (assets: readonly Asset[]) => void
) => {
  const pending = new Map<string, Promise<string | null>>()
  const running = new Set<string>()

  const start = (asset: Asset | undefined) => {
    if (
      !asset ||
      asset.kind !== 'video' ||
      asset.durationUs <= 0 ||
      asset.durationUs > MAX_WARMUP_US ||
      pending.has(asset.id)
    )
      return undefined
    const job: Promise<string | null> = queue.run('proxy', async () => {
      if (pending.get(asset.id) !== job) return null
      running.add(asset.id)
      return generate(asset)
    })
    pending.set(asset.id, job)
    void job.then(() => {
      if (pending.get(asset.id) === job) pending.delete(asset.id)
      running.delete(asset.id)
    })
    return () => {
      if (!running.has(asset.id) && pending.get(asset.id) === job)
        pending.delete(asset.id)
    }
  }

  const discard = (assets: readonly Asset[]) => {
    remove(
      assets.filter((asset) => {
        const job = pending.get(asset.id)
        pending.delete(asset.id)
        if (!job || !running.has(asset.id)) return true
        void job.then(() => remove([asset]))
        return false
      })
    )
  }

  return { start, discard, get: (id: string) => pending.get(id) }
}
