import type { Asset } from '@trimo/core'
import { thumbnailJobs } from '@/lib/job-queue'
import { passKey } from './thumbnail-order'

const MAX_THUMBS = 60
const FIRST_PASS_THUMBS = 8

export const loadThumbnailPasses = async (
  asset: Pick<Asset, 'id' | 'kind' | 'durationUs'>,
  wanted: () => boolean,
  load: (timesUs: number[], stepUs: number) => Promise<void>
) => {
  await thumbnailJobs.run(
    'preview',
    async () => {
      if (wanted()) await load([0], Number.POSITIVE_INFINITY)
    },
    passKey(asset.id, 'cover')
  )
  if (!wanted() || asset.kind === 'image') return
  const stepUs = Math.max(1_000_000, Math.ceil(asset.durationUs / MAX_THUMBS))
  const count = Math.ceil(asset.durationUs / stepUs)
  if (count <= 1) return
  const pass = (stride: number) =>
    thumbnailJobs.run(
      'detail',
      async () => {
        if (!wanted()) return
        const step = stepUs * stride
        await load(
          Array.from({ length: Math.ceil(count / stride) }, (_, i) => i * step),
          step
        )
      },
      passKey(asset.id, stride > 1 ? 'coarse' : 'full')
    )
  const stride = Math.ceil(count / FIRST_PASS_THUMBS)
  if (stride > 1) await pass(stride)
  if (wanted()) await pass(1)
}
