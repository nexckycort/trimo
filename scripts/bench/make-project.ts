import { mkdir, open } from 'node:fs/promises'
import path from 'node:path'
import { $ } from 'bun'
import {
  addOverlay,
  addText,
  type Asset,
  createProject,
  insertClips,
  type Project,
  setTransitionForAll,
  toProjectArchive,
} from '../../packages/core/src/index.ts'
import { writeZip } from '../../packages/core/src/project-zip/index.ts'

const CLIP_SECONDS = 4
const CLIPS = 10
const mediaDir = path.join(import.meta.dir, 'fixtures', 'project')
const matrix = Bun.argv.includes('--layers')
const assetsDir = matrix
  ? path.join(import.meta.dir, 'fixtures', 'layers')
  : path.join(import.meta.dir, '../../apps/mobile/benchmark/src/main/assets')

const clipFile = (index: number) =>
  path.join(mediaDir, `bench-${String(index + 1).padStart(2, '0')}.mp4`)

const encodeClip = async (index: number) => {
  const file = clipFile(index)
  if (await Bun.file(file).exists()) return
  const picture = `testsrc2=size=1920x1080:rate=30,hue=h=${index * 36},format=yuv420p`
  const tone = `sine=frequency=${220 + index * 40}:sample_rate=48000`
  await $`ffmpeg -hide_banner -loglevel error -y -f lavfi -i ${picture} -f lavfi -i ${tone} -t ${CLIP_SECONDS} -c:v libx264 -profile:v high -preset veryfast -b:v 8M -maxrate 10M -bufsize 16M -g 30 -c:a aac -b:a 128k -shortest -movflags +faststart -f mp4 ${`${file}.part`}`
  await $`mv ${`${file}.part`} ${file}`
}

const asset = (index: number): Asset => ({
  id: path.basename(clipFile(index), '.mp4'),
  uri: clipFile(index),
  kind: 'video',
  durationUs: CLIP_SECONDS * 1_000_000,
  width: 1920,
  height: 1080,
})

const projectOf = (id: string, name: string, clips: number) =>
  insertClips(
    createProject({ id, name, now: 0 }),
    Array.from({ length: clips }, (_, index) => ({
      clipId: `${id}-clip-${index + 1}`,
      asset: asset(index),
    })),
    0
  )

const layered = (project: Project) =>
  addText(
    addText(
      addOverlay(
        setTransitionForAll(project, { kind: 'dissolve', durationUs: 500_000 }),
        asset(5),
        'bench-overlay',
        1_000_000
      ),
      'bench-title',
      500_000,
      'Trimo benchmark'
    ),
    'bench-caption',
    6_000_000,
    'Layered project'
  )

const writeArchive = async (project: Project) => {
  const archive = toProjectArchive(project, { appVersion: 'bench', now: 0 })
  const file = path.join(assetsDir, `${project.id}.trimo`)
  const output = await open(file, 'w')
  try {
    await writeZip(
      async (position, data) => {
        const result = await output.write(data, 0, data.length, position)
        if (result.bytesWritten !== data.length)
          throw new Error('Incomplete archive write')
      },
      [
        { path: 'manifest.json', blob: new Blob([archive.manifest]) },
        { path: 'project.json', blob: new Blob([archive.project]) },
        ...archive.media.map((entry) => ({
          path: entry.path,
          blob: Bun.file(entry.uri),
        })),
      ],
      new Date(1980, 0, 1)
    )
  } finally {
    await output.close()
  }
  console.log(file, Bun.file(file).size)
}

await mkdir(mediaDir, { recursive: true })
await mkdir(assetsDir, { recursive: true })
await Array.from({ length: CLIPS }, (_, index) => index).reduce(
  (done, index) => done.then(() => encodeClip(index)),
  Promise.resolve()
)
if (matrix) {
  const plain = projectOf('bench-plain', 'Bench plain', 5)
  const both = layered(plain)
  const cuts = { ...plain, clips: both.clips, texts: both.texts }
  await writeArchive({ ...plain, texts: both.texts })
  await writeArchive({ ...cuts, id: 'bench-cuts', name: 'Bench cuts' })
  await writeArchive({
    ...both,
    clips: plain.clips,
    id: 'bench-overlay',
    name: 'Bench overlay',
  })
  await writeArchive({ ...both, id: 'bench-both', name: 'Bench both' })
  const uri = path.join(mediaDir, 'bench-06.jpg')
  if (!(await Bun.file(uri).exists()))
    await $`ffmpeg -hide_banner -loglevel error -f lavfi -i testsrc2=size=4000x3000:rate=1 -frames:v 1 -q:v 2 ${uri}`
  const photo: Asset = {
    ...asset(5),
    uri,
    kind: 'image',
    width: 4000,
    height: 3000,
  }
  await writeArchive({
    ...both,
    id: 'bench-photo',
    name: 'Bench photo',
    assets: { ...both.assets, [photo.id]: photo },
  })
} else {
  await writeArchive(projectOf('bench-simple', 'Bench simple', CLIPS))
  await writeArchive(layered(projectOf('bench-layered', 'Bench layered', 5)))
}
