import { mkdir } from 'node:fs/promises'
import { media, output } from './config'

export const clips = [
  [
    '01-cascada',
    'Caio Cezar',
    'stunning-drone-view-of-waterfall-in-iceland-34476954',
    '34476954/14609302_3840_2160_30fps.mp4',
  ],
  [
    '02-dunas',
    'Walid Ahmad',
    'serene-aerial-view-of-vast-desert-dunes-33273198',
    '33273198/14174218_3840_2160_30fps.mp4',
  ],
  [
    '03-glaciar',
    'Florian Delée',
    'majestic-drone-view-of-french-alpine-glacier-30625450',
    '30625450/13110243_3840_2160_30fps.mp4',
  ],
  [
    '04-geiser',
    'Sergey Guk',
    'aerial-view-of-icelandic-geyser-eruption-in-winter-29415894',
    '29415894/12666766_3840_2160_60fps.mp4',
  ],
  [
    '05-mar',
    'Miguel Costa',
    'serene-drone-shot-of-ocean-waves-in-portugal-31199311',
    '31199311/13326707_3840_2160_50fps.mp4',
  ],
  [
    '06-acantilados',
    'Radd',
    'aerial-view-of-algarve-coastline-cliffs-29865804',
    '29865804/12822627_3840_2160_30fps.mp4',
  ],
] as const

export const sources = clips.map((clip) => `${media}/${clip[0]}.mp4`)

if (import.meta.main) {
  await mkdir(`${media}/originals`, { recursive: true })
  for (const [slug, , page, path] of clips) {
    const original = `${media}/originals/${slug}.mp4`
    const download = `https://videos.pexels.com/video-files/${path}`
    if (!(await Bun.file(original).exists())) {
      await Bun.$`curl --fail --location --retry 2 --remove-on-error -o ${original} ${download}`
    }
    const size =
      await Bun.$`ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=s=x:p=0 ${original}`.text()
    if (size.trim() !== '3840x2160')
      throw new Error(`${page}: expected UHD, received ${size}`)
    await Bun.$`ffmpeg -y -v error -i ${original} -t 7 -map 0:v:0 -c copy -movflags +faststart ${media}/${slug}.mp4`
  }
  await Bun.write(
    `${output}/credits.md`,
    [
      '# Créditos',
      '',
      'Música original sintetizada por `demo/score.ts` para este video.',
      '',
      'Metraje bajo la [licencia de Pexels](https://www.pexels.com/license/). Los clips importados son extractos UHD con el video original, sin recodificar.',
      '',
      ...clips.map(
        (clip) =>
          `- ${clip[0]} — ${clip[1]}. [Pexels](https://www.pexels.com/video/${clip[2]}/) · [UHD](https://videos.pexels.com/video-files/${clip[3]})`
      ),
      '',
    ].join('\n')
  )
}
