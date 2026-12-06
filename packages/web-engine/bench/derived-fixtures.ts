import { mkdir } from 'node:fs/promises'
import { $ } from 'bun'

const PORTRAIT =
  'https://upload.wikimedia.org/wikipedia/commons/b/b6/Women_Portrait_Creative_Commons.jpg'

export async function derivedFixtures(directory: string) {
  await mkdir(directory, { recursive: true })
  const portrait = `${directory}/portrait.jpg`
  if (!(await Bun.file(portrait).exists())) {
    const response = await fetch(PORTRAIT, {
      headers: { 'User-Agent': 'trimo-bench/1.0' },
    })
    if (!response.ok)
      throw new Error(`Could not download the portrait: ${response.status}`)
    await Bun.write(portrait, response)
  }
  if (!Bun.which('ffmpeg'))
    throw new Error('FFmpeg is required to animate the portrait fixtures')
  await animate(portrait, `${directory}/person.mp4`, {
    video: `scale=800:534,${zoom(0.011, 36, '480x320')},setpts='(N+floor(N/4))/(30*TB)'`,
    frames: 36,
    gop: 12,
    seconds: 1.5,
    extra: ['-fps_mode', 'vfr'],
    tone: '0.45*sin(2*PI*410*t)*lt(t\\,0.36)+0.35*sin(2*PI*800*t)*gt(t\\,0.8)',
  })
  const stereo = `${directory}/person-1080-stereo.mp4`
  await animate(portrait, stereo, {
    video: `scale=2400:1600,${zoom(0.001, 300, '1920x1280')}`,
    frames: 300,
    gop: 60,
    seconds: 10,
    extra: [],
    tone: '0.3*sin(2*PI*410*t)*between(t\\,8.8\\,9.2)|0.3*sin(2*PI*800*t)*between(t\\,0.8\\,1.2)',
  })
  const long = `${directory}/person-portrait-long.mp4`
  if (!(await Bun.file(long).exists()))
    await $`ffmpeg -hide_banner -loglevel error -y -stream_loop 59 -display_rotation:v:0 90 -i ${stereo} -c copy ${long}`
}

async function animate(
  portrait: string,
  path: string,
  options: {
    video: string
    frames: number
    gop: number
    seconds: number
    extra: string[]
    tone: string
  }
) {
  if (await Bun.file(path).exists()) return
  await $`ffmpeg -hide_banner -loglevel error -y -threads 2 -i ${portrait} -f lavfi -i ${`aevalsrc=${options.tone}:s=48000`} -vf ${options.video} -frames:v ${options.frames} ${options.extra} -c:v libx264 -preset veryfast -pix_fmt yuv420p -g ${options.gop} -bf 2 -x264-params scenecut=0 -t ${options.seconds} -c:a aac ${path}`
}

const zoom = (step: number, frames: number, size: string) =>
  `zoompan=z='1+${step}*on':x='iw/2-iw/(2*zoom)':y='ih/2-ih/(2*zoom)':d=${frames}:s=${size}:fps=30`
