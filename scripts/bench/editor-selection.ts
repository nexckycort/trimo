import { deepStrictEqual, strictEqual } from 'node:assert'
import {
  projectWith,
  videoAsset,
} from '../../packages/core/src/fixtures.test-support.ts'
import { droppedPicks } from '../../packages/core/src/template-picks.ts'
import { fillSlot, templateSlots } from '../../packages/core/src/template.ts'
import {
  projectDurationUs,
  projectEndUs,
} from '../../packages/core/src/timeline.ts'

const median = (run: () => number, expected: number, warmup = 5) => {
  const samples = Array.from({ length: warmup + 30 }, () => {
    const start = performance.now()
    const result = run()
    const elapsed = performance.now() - start
    strictEqual(result, expected)
    return elapsed
  })
    .slice(warmup)
    .sort((a, b) => a - b)
  return (samples[14] + samples[15]) / 2
}

for (const count of [10, 100, 500, 1000]) {
  const picks = Array.from({ length: count }, (_, i) =>
    videoAsset('v' + i, 2_000_000)
  )
  const project = projectWith(...picks)
  const next = picks.with(count - 1, videoAsset('new', 2_000_000))
  deepStrictEqual(droppedPicks(picks, next), [picks.at(-1)])
  const replace = () => {
    const edited = fillSlot(project, project.clips.at(-1)!.id, next[count - 1])
    const last = templateSlots(edited).at(-1)!
    strictEqual(last.assetId, 'new')
    return last.startUs + last.durationUs + projectDurationUs(edited)
  }
  const duration = () => {
    let total = 0
    for (let i = 0; i < 100; i++)
      total += projectDurationUs(project) + projectEndUs(project)
    return total
  }
  const slots = () => {
    let total = 0
    for (let i = 0; i < 100; i++)
      total += templateSlots(project)[i % count].index
    return total
  }
  console.log({
    count,
    replaceAndLayoutMs: median(replace, 4_000_000 * count, 105),
    duration100Ms: median(duration, 400_000_000 * count),
    slots100Ms: median(slots, count === 10 ? 450 : 4950),
    replaceOneCleanupMs: median(() => droppedPicks(picks, next).length, 1),
  })
}
