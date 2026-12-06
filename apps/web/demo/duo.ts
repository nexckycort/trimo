import { mkdir, rm } from 'node:fs/promises'
import { Schema } from 'effect'
import { work } from './config'
import { score } from './score'

const dir = `${work}/duo/web`
const command = process.argv[2]

if (command === 'clips') {
  const { at, keys } = await import('./take')
  const exportStart = at('export') + 0.1
  const exportSeconds = 2
  const clips: Record<
    string,
    { start: number; seconds: number; speed?: number }
  > = {
    scrub: { start: at('scrub') + 0.1, seconds: 3 },
    filters: { start: at('hook') + 0.85, seconds: 3.5 },
    split: { start: at('split') + 0.1, seconds: 2.6 },
    trim: { start: at('trim') + 0.1, seconds: 2 },
    reorder: { start: at('reorder') + 0.1, seconds: 2.4 },
    transition: { start: at('transition') + 0.6, seconds: 3.2 },
    speed: { start: at('speed') + 0.5, seconds: 2.6 },
    keyframe: { start: at('keyframe') + 0.3, seconds: 4.9 },
    text: { start: at('text') + 0.4, seconds: 3.6 },
    sweep: { start: at('sweep') + 0.3, seconds: 2.6 },
    final: { start: at('final') + 0.4, seconds: 3.5 },
    export: {
      start: exportStart,
      seconds: exportSeconds,
      speed: Math.round((at('result') + 0.5 - exportStart) / exportSeconds),
    },
  }
  await rm(dir, { recursive: true, force: true })
  const manifest: Record<
    string,
    { frames: number; speed: number; chips: typeof keys }
  > = {}
  for (const [name, clip] of Object.entries(clips)) {
    const speed = clip.speed ?? 1
    const frames = Math.round(clip.seconds * 60)
    await mkdir(`${dir}/${name}`, { recursive: true })
    await Bun.$`ffmpeg -hide_banner -v error -y -ss ${clip.start} -t ${clip.seconds * speed + 0.2} -i ${work}/capture.mkv -an -vf ${`setpts=(PTS-STARTPTS)/${speed},fps=60`} -frames:v ${frames} -q:v 3 -threads 2 ${dir}/${name}/%04d.jpg`
    const chips =
      speed === 1
        ? keys
            .filter(
              (key) =>
                key.seconds >= clip.start &&
                key.seconds < clip.start + clip.seconds
            )
            .map((key) => ({ ...key, seconds: key.seconds - clip.start }))
        : []
    manifest[name] = { frames, speed, chips }
  }
  await Bun.write(`${dir}/clips.json`, JSON.stringify(manifest, null, 2))
  console.table(
    Object.entries(manifest).map(([name, clip]) => ({
      name,
      frames: clip.frames,
      speed: clip.speed,
      chips: clip.chips
        .map((chip) => `${chip.key}@${chip.seconds.toFixed(2)}`)
        .join(' '),
    }))
  )
  process.exit(0)
}

if (command === 'score') {
  const [input, output] = process.argv.slice(3)
  if (!input || !output)
    throw new Error('Usage: bun demo/duo.ts score <plan.json> <out.wav>')
  const plan = Schema.decodeUnknownSync(
    Schema.Struct({
      sections: Schema.Array(
        Schema.Struct({
          kind: Schema.Literals(['drop', 'build', 'end']),
          beats: Schema.Number,
        })
      ),
      accents: Schema.Array(Schema.Number),
    })
  )(await Bun.file(input).json())
  await Bun.write(
    output,
    score(plan.sections, { drive: true, accents: plan.accents })
  )
  process.exit(0)
}

throw new Error('Usage: bun demo/duo.ts clips | score <plan.json> <out.wav>')
