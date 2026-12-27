import { deepStrictEqual } from 'node:assert'
import {
  projectWith,
  videoAsset,
} from '../../packages/core/src/fixtures.test-support.ts'
import {
  createTemplate,
  fillSlot,
  projectFromTemplate,
} from '../../packages/core/src/template.ts'
import { pruneAssets } from '../../packages/core/src/timeline.ts'

const input = { id: 'copy', name: 'Copy', now: 1 }

for (const count of [10, 30, 100, 500, 1000]) {
  const videos = Array.from({ length: count }, (_, i) =>
    videoAsset('v' + i, 5_000_000)
  )
  const source = projectWith(...videos)
  const template = createTemplate(source, input)
  const picks = videos.map((video) =>
    videoAsset('p' + video.id, video.durationUs)
  )
  const build = () => projectFromTemplate(template, picks, input)
  const filled = source.clips.reduce(
    (project, clip, index) => fillSlot(project, clip.id, picks[index]!),
    source
  )
  deepStrictEqual(
    build(),
    pruneAssets({
      ...filled,
      id: input.id,
      name: input.name,
      createdAt: input.now,
      updatedAt: input.now,
    })
  )
  const samples = Array.from({ length: 36 }, () => {
    const start = performance.now()
    const project = build()
    const elapsed = performance.now() - start
    if (project?.clips.length !== count)
      throw new Error('Unexpected slot count')
    return elapsed
  })
    .slice(6)
    .sort((a, b) => a - b)
  console.log({
    count,
    medianMs: (samples[14]! + samples[15]!) / 2,
    p95Ms: samples[28],
  })
}
