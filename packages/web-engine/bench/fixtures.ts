import { mkdir } from 'node:fs/promises'
import { $ } from 'bun'

if (!Bun.which('ffmpeg')) {
  console.log(
    'FFmpeg unavailable. The benchmark page can generate H.264 fixtures with WebCodecs.'
  )
  process.exit(0)
}

const directory = `${import.meta.dir}/fixtures`
await mkdir(directory, { recursive: true })
for (const size of ['1920x1080', '3840x2160']) {
  const path = `${directory}/${size}.mp4`
  // oxlint-disable-next-line eslint/no-await-in-loop -- Keep both fixture encoders sequential to cap memory use.
  await generate(size, path, process.argv.includes('--reference-proxies'))
}
const withAudio = `${directory}/1920x1080-av.mp4`
if (!(await Bun.file(withAudio).exists())) {
  await $`ffmpeg -hide_banner -loglevel error -y -i ${`${directory}/1920x1080.mp4`} -f lavfi -i ${'sine=frequency=440:sample_rate=48000'} -t 12 -map 0:v -map 1:a -c:v copy -c:a aac -b:a 128k -shortest -movflags +faststart ${withAudio}`
}

async function generate(size: string, path: string, references: boolean) {
  if (!(await Bun.file(path).exists())) {
    await $`ffmpeg -hide_banner -loglevel error -y -f lavfi -i ${`testsrc2=s=${size}:r=30`} -t 12 -an -c:v libx264 -threads 3 -preset veryfast -pix_fmt yuv420p -g 60 -keyint_min 60 -sc_threshold 0 -bf 2 -movflags +faststart ${path}`
  }
  const reference = `${directory}/${size}-proxy.mp4`
  if (references && !(await Bun.file(reference).exists())) {
    await $`ffmpeg -hide_banner -loglevel error -y -threads 3 -i ${path} -vf scale=1280:720 -an -c:v libx264 -threads 3 -preset veryfast -profile:v baseline -b:v 3M -pix_fmt yuv420p -g 8 -keyint_min 8 -sc_threshold 0 -bf 0 -movflags +faststart ${reference}`
  }
}
