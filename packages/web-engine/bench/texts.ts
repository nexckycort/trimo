import {
  addCaptions,
  addText,
  applyTextTemplate,
  CAPTION_LAYOUTS,
  createProject,
  insertClips,
  type Project,
  setTextAnimation,
  TEXT_TEMPLATES,
  toEngineTimeline,
} from '@trimo/core'
import { createEngine, type FrameEvent } from '../src/index.ts'
import {
  distribution,
  mountCanvas,
  nextAnimation,
  now,
  round,
  watchFrames,
} from './harness.ts'
import { durationUs, loadFixture } from './media.ts'

const TEXTS = 20
const PLAY_US = 10_000_000
const WORDS = 'esto es una prueba de subtítulos en vivo con muchas palabras'

const buildProject = (texts: boolean): Project => {
  const base = insertClips(
    createProject({ id: 'bench-texts', name: 'Bench texts', now: 0 }),
    [
      {
        clipId: 'clip',
        asset: {
          id: 'asset',
          uri: 'fixture',
          kind: 'video',
          width: 1920,
          height: 1080,
          durationUs,
        },
      },
    ],
    0
  )
  if (!texts) return base
  const styled = Array.from({ length: TEXTS }, (_, index) => index).reduce(
    (project, index) => {
      const id = `text-${index}`
      const template = TEXT_TEMPLATES[index % TEXT_TEMPLATES.length]!
      const added = addText(
        project,
        id,
        (index % 5) * 400_000,
        `Texto ${index + 1} ${template.id}`,
        {
          size: 0.035,
        }
      )
      const templated = applyTextTemplate(added, id, template.id)
      const placed = {
        ...templated,
        texts: templated.texts.map((text) =>
          text.id !== id
            ? text
            : {
                ...text,
                endUs: durationUs,
                x: 0.15 + (index % 4) * 0.23,
                y: 0.08 + Math.floor(index / 4) * 0.16,
                keyframes:
                  index % 7 === 0
                    ? [
                        {
                          offsetUs: 0,
                          x: 0.2,
                          y: 0.1,
                          size: 0.03,
                          easing: 'linear' as const,
                        },
                        {
                          offsetUs: durationUs,
                          x: 0.8,
                          y: 0.6,
                          size: 0.05,
                          easing: 'linear' as const,
                        },
                      ]
                    : [],
              }
        ),
      }
      return setTextAnimation(placed, id, 'out', {
        kind: 'fade',
        durationUs: 400_000,
      })
    },
    base
  )
  const words = WORDS.split(' ')
  const segments = Array.from({ length: 16 }, (_, index) => ({
    text: `${words[index % words.length]} ${words[(index + 3) % words.length]}`,
    startUs: index * 700_000,
    endUs: index * 700_000 + 650_000,
    words: [],
  }))
  return addCaptions(
    styled,
    segments,
    'bold',
    (index) => `caption-${index}`,
    CAPTION_LAYOUTS.singleLine
  )
}

const play = async (texts: boolean, fixture: Blob) => {
  const engine = createEngine(mountCanvas(960, 540))
  const frames = watchFrames(engine)
  try {
    const timeline = toEngineTimeline(buildProject(texts))
    await frames.measure(
      () => engine.setTimeline(timeline, { fixture }),
      (frame) => frame.sourceTimeUs === 0
    )
    const renderSamples: number[] = []
    const gaps: number[] = []
    let last = 0
    const record = (frame: FrameEvent) => {
      renderSamples.push(frame.renderMs)
      if (last) gaps.push(frame.submittedAtMs - last)
      last = frame.submittedAtMs
    }
    const started = now()
    let ticks = 0
    frames.listen(record)
    engine.play()
    while (engine.readTime() < PLAY_US && now() - started < 14_000) {
      if (frames.error) throw frames.error
      ticks++
      // oxlint-disable-next-line eslint/no-await-in-loop -- Count display frames while the worker plays.
      await nextAnimation()
    }
    engine.pause()
    const elapsedMs = now() - started
    const stats = await engine.stats()
    return {
      texts: timeline.texts.length,
      displayHz: round((ticks / elapsedMs) * 1000),
      submittedHz: round((renderSamples.length / elapsedMs) * 1000),
      renderMs: distribution(renderSamples),
      frameGapMs: distribution(gaps),
      gapsOver25Ms: gaps.filter((gap) => gap > 25).length,
      textBytes: stats.textBytes,
    }
  } finally {
    await engine.dispose()
  }
}

export const benchmarkTexts = async () => {
  const fixture = await loadFixture(1920, 1080)
  return {
    baseline: await play(false, fixture),
    texts: await play(true, fixture),
  }
}
