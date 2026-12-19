import { describe, expect, test } from 'bun:test'
import { addAudioClip } from './audio.ts'
import { addCaptionCues } from './captions.ts'
import { addFilterSegment } from './filter-segments.ts'
import {
  audioAsset,
  overlayOn,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import { projectDurationUs } from './timeline.ts'
import {
  type TranscriptWord,
  cutTranscript,
  fillerWord,
  planTranscriptCut,
  timedTranscript,
  toggleTranscriptSelection,
  transcriptSource,
} from './transcript-cuts.ts'

const SECOND = 1_000_000

const sample = () =>
  projectWith(
    videoAsset('intro', SECOND),
    videoAsset('speech', 5 * SECOND),
    videoAsset('outro', SECOND)
  )

const selectedSource = (project = sample()) => {
  const target = transcriptSource(project, 'clip-speech')
  if (target.status !== 'ready') throw new Error('Invalid test fixture')
  return target.source
}

const word = (text: string, start: number, end: number): TranscriptWord => ({
  timed: end > start,
  text,
  startUs: Math.round(start * SECOND),
  endUs: Math.round(end * SECOND),
})

describe('transcript cuts', () => {
  test('removes selected speech from only the selected clip and ripples later items', () => {
    const project = addCaptionCues(
      sample(),
      [
        {
          text: 'After the selected clip',
          startUs: 6 * SECOND,
          endUs: 7 * SECOND,
        },
      ],
      'classic',
      () => 'later-caption'
    )
    const source = selectedSource(project)
    const words = [
      word('Hola', 1.2, 1.5),
      word('eh', 1.7, 2.1),
      word('amigos', 2.3, 2.7),
      word('mmm', 4, 4.3),
      word('listo', 5, 5.4),
    ]
    const picked = new Set([1, 3])
    const result = cutTranscript(project, source, words, picked, () =>
      Bun.randomUUIDv7()
    )
    expect(projectDurationUs(result)).toBe(6_300_000)
    expect(
      result.clips.map((clip) => [clip.assetId, clip.inUs, clip.outUs])
    ).toEqual([
      ['intro', 0, SECOND],
      ['speech', 0, 700_000],
      ['speech', 1_100_000, 3_000_000],
      ['speech', 3_300_000, 5 * SECOND],
      ['outro', 0, SECOND],
    ])
    expect(result.texts[0]?.startUs).toBe(5_300_000)
    expect(project.clips.length).toBe(3)
    expect(result.assets).toBe(project.assets)
  })

  test('does not reuse stale timestamps after a clip moves or its input changes', () => {
    const project = sample()
    const source = selectedSource(project)
    const shifted = {
      ...project,
      clips: project.clips.map((clip) =>
        clip.id === 'clip-intro' ? { ...clip, outUs: 800_000 } : clip
      ),
    }
    const words = [word('eh', 1.7, 2.1)]
    expect(planTranscriptCut(shifted, source, words, new Set([0])).status).toBe(
      'stale'
    )
    expect(cutTranscript(shifted, source, words, new Set([0]), () => '')).toBe(
      shifted
    )
  })

  test('keeps the original project when the selection cannot be cut', () => {
    const project = sample()
    const source = selectedSource(project)
    const check = (
      words: TranscriptWord[],
      expected: ReturnType<typeof planTranscriptCut>['status'],
      current = project
    ) => {
      const picked = new Set([0])
      expect(planTranscriptCut(current, source, words, picked).status).toBe(
        expected
      )
      expect(cutTranscript(current, source, words, picked, () => 'new')).toBe(
        current
      )
    }

    check([word('untimed', 2, 2)], 'empty')
    check([word('whole', 1, 6)], 'whole')
    check([word('tiny head', 1.05, 2)], 'tiny')
    check([word('selected', 2, 2.6), word('unselected', 2.5, 2.8)], 'speech')
    check([word('selected', 2, 2.6), word('untimed', 2.5, 2.5)], 'speech')
    const cut = [word('cut', 2, 2.6)]
    check(
      cut,
      'layers',
      addAudioClip(project, audioAsset('music', SECOND), 'bed', 2 * SECOND)
    )
    check(cut, 'layers', {
      ...project,
      overlays: [overlayOn('overlay', 'intro', 2_500_000, SECOND)],
    })
  })

  test('shortens spanning captions and filters without blocking a music bed', () => {
    const captioned = addCaptionCues(
      sample(),
      [{ text: 'Overlapping caption', startUs: 2 * SECOND, endUs: 3 * SECOND }],
      'classic',
      () => 'caption'
    )
    const filtered = addFilterSegment(captioned, 'filter', 2 * SECOND, 'warm')
    const project = addAudioClip(
      filtered,
      audioAsset('music', 5 * SECOND),
      'bed',
      SECOND
    )
    const source = selectedSource(project)
    const words = [word('cut', 2.3, 2.5)]
    const picked = new Set([0])
    expect(planTranscriptCut(project, source, words, picked).status).toBe(
      'ready'
    )
    const result = cutTranscript(project, source, words, picked, () => 'new')
    expect(result.texts[0]?.endUs).toBe(2_800_000)
    expect(result.filters?.[0]?.endUs).toBe(4_800_000)
    expect(result.audioClips[0]?.startUs).toBe(SECOND)
    const after = addAudioClip(
      sample(),
      audioAsset('music', SECOND),
      'bed',
      2_500_000
    )
    expect(planTranscriptCut(after, source, words, picked).status).toBe('ready')
  })

  test('finds kept speech under any selected word, in whatever order the words come', () => {
    const project = sample()
    const source = selectedSource(project)
    const status = (words: TranscriptWord[], kept: string[]) =>
      planTranscriptCut(
        project,
        source,
        words,
        new Set(
          words.flatMap((item, at) => (kept.includes(item.text) ? [] : at))
        )
      ).status
    const nested = [
      word('long', 2, 4),
      word('inside', 2.2, 2.4),
      word('short', 2.5, 2.6),
      word('late', 3.5, 3.8),
    ]
    expect(status(nested, ['late'])).toBe('speech')
    expect(status(nested, ['inside'])).toBe('speech')
    expect(status(nested.toReversed(), ['late'])).toBe('speech')
    const apart = [
      word('first', 1.5, 1.8),
      word('kept', 2.2, 2.6),
      word('second', 3, 3.4),
      word('pause', 3.4, 3.4),
      word('third', 4, 4.4),
    ]
    expect(status(apart, ['kept', 'pause'])).toBe('ready')
    expect(status(apart.toReversed(), ['kept', 'pause'])).toBe('ready')
    expect(status(apart, ['kept', 'pause', 'third'])).toBe('ready')
    const touching = [word('cut', 2, 3), word('pause', 2.5, 2.5)]
    expect(status(touching, ['pause'])).toBe('speech')
    expect(status(touching.toReversed(), ['pause'])).toBe('speech')
    const malformed = { ...word('first', 1.5, 1.8), endUs: Number.NaN }
    expect(status([malformed, ...touching], ['pause'])).toBe('speech')
  })

  test('plans a long transcript like checking every word against every cut', () => {
    const project = projectWith(videoAsset('speech', 600 * SECOND))
    const source = selectedSource(project)
    let state = 7
    const random = (limit: number) => {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
      return state % limit
    }
    for (let round = 0; round < 200; round++) {
      const words = Array.from({ length: 1 + random(40) }, (_, at) => {
        const startUs = random(60) * 500_000
        const endUs = startUs + random(4) * 400_000
        return { text: `w${at}`, startUs, endUs, timed: endUs > startUs }
      }).sort((a, b) => a.startUs - b.startUs || a.endUs - b.endUs)
      const picked = new Set(words.flatMap((_, at) => (random(3) ? at : [])))
      const blocked = words.some(
        (kept, at) =>
          (!kept.timed || !picked.has(at)) &&
          words.some(
            (cut, other) =>
              cut.timed &&
              picked.has(other) &&
              cut.startUs < Math.max(kept.startUs, kept.endUs) &&
              kept.startUs < cut.endUs
          )
      )
      const plan = planTranscriptCut(project, source, words, picked)
      expect(plan.status === 'speech').toBe(blocked)
    }
  })

  test('skips an untimed word during selection and never bridges its short gap', () => {
    const project = sample()
    const words = [
      word('um', 1.2, 1.48),
      word('so', 1.5, 1.5),
      word('uh', 1.52, 1.7),
    ]
    const first = new Set([0])
    expect(toggleTranscriptSelection(words, first, 0, 1, false)).toEqual(first)
    const picked = toggleTranscriptSelection(words, first, 0, 2, true)
    expect([...picked]).toEqual([0, 2])
    const source = selectedSource(project)
    expect(planTranscriptCut(project, source, words, picked).status).toBe(
      'tiny'
    )
    expect(cutTranscript(project, source, words, picked, () => 'new')).toBe(
      project
    )
  })

  test('never cuts a long silent gap between adjacent suggestions', () => {
    const project = sample()
    const plan = planTranscriptCut(
      project,
      selectedSource(project),
      [word('um', 1.2, 1.5), word('uh', 4.4, 4.5)],
      new Set([0, 1])
    )
    expect(plan).toEqual({
      status: 'ready',
      removedUs: 400_000,
      ranges: [
        { startUs: 1_200_000, endUs: 1_500_000 },
        { startUs: 4_400_000, endUs: 4_500_000 },
      ],
    })
  })

  test('keeps untimed words inside the source window and ignores empty text', () => {
    const result = timedTranscript(
      [
        {
          text: 'source',
          startUs: SECOND,
          endUs: 6 * SECOND,
          words: [
            word('outside', 0.4, 1.2),
            word('valid', 1.1, 1.4),
            { text: 'so', startUs: 2 * SECOND, endUs: 2 * SECOND },
            { text: 'then', startUs: 3 * SECOND, endUs: 2 * SECOND },
            word(' ', 4, 5),
            word('outside', 6, 6),
          ],
        },
        { text: 'untimed', startUs: 2 * SECOND, endUs: 3 * SECOND, words: [] },
      ],
      selectedSource()
    )
    expect(result).toEqual([
      word('valid', 1.1, 1.4),
      word('so', 2, 2),
      word('then', 3, 2),
    ])
  })

  test('supports explicit filler suggestions and a keyboard extension without selecting other words', () => {
    expect(fillerWord('¡Ehh!', 'es')).toBe(true)
    expect(fillerWord('umm…', 'en')).toBe(true)
    expect(fillerWord('este', 'es')).toBe(false)
    expect(fillerWord('like', 'en')).toBe(false)
    expect(fillerWord('erm', 'auto')).toBe(true)
    expect(fillerWord('eh', 'auto')).toBe(true)
    expect(fillerWord('erm', 'fr')).toBe(false)
    const words = Array.from({ length: 7 }, (_, i) => word('word', i, i + 1))
    const picked = new Set([2, 6])
    expect([...toggleTranscriptSelection(words, picked, 2, 4, true)]).toEqual([
      2, 6, 3, 4,
    ])
    expect([...toggleTranscriptSelection(words, picked, 2, 2, false)]).toEqual([
      6,
    ])
  })
})
