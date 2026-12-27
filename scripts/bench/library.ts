import { deepStrictEqual } from 'node:assert'
import { createLibraryRows } from '../../apps/mobile/src/lib/library-rows.ts'
import { toProjectRow } from '../../apps/mobile/src/projects/project-list.ts'
import {
  projectWith,
  videoAsset,
} from '../../packages/core/src/fixtures.test-support.ts'
import {
  decodeProjectSummary,
  encodeProject,
} from '../../packages/core/src/project-file.ts'

const project = projectWith(
  ...Array.from({ length: 50 }, (_, index) =>
    videoAsset(String(index), 5_000_000)
  )
)
const files = Array.from({ length: 100 }, (_, index) => ({
  name: `${index}.json`,
  text: encodeProject({ ...project, id: String(index) }),
}))

const read = async (file: (typeof files)[number]) => {
  const result = decodeProjectSummary(file.text)
  if (result._tag !== 'Ok') throw new Error(result._tag)
  return toProjectRow(result.summary)
}

const rows = createLibraryRows(read)
const expected = await Promise.all(files.map(read))
for (const mode of ['full', 'cached', 'one changed']) {
  const samples: number[] = []
  for (let index = 0; index < 35; index++) {
    const start = performance.now()
    if (mode === 'one changed') rows.invalidate(String(index))
    // oxlint-disable-next-line no-await-in-loop -- concurrent samples would share pending reads.
    const actual = await (mode === 'full'
      ? Promise.all(files.map(read))
      : rows.list(files))
    const elapsed = performance.now() - start
    deepStrictEqual(actual, expected)
    if (index >= 5) samples.push(elapsed)
  }
  samples.sort((a, b) => a - b)
  console.log(mode, 'p50 ms', samples[14], 'p95 ms', samples[28])
}
