import { describe, expect, test } from 'bun:test'
import type { CaptionSegment } from './captions.ts'
import {
  decodeSpeechRuns,
  encodeSpeechRuns,
  recallSpeech,
  recognizeSpeech,
  rememberSpeech,
  type SpeechRun,
} from './speech-runs.ts'

const SECOND = 1_000_000

type Source = {
  uri: 'a' | 'b'
  inUs: number
  outUs: number
  offsetUs: number
  speed?: number
}

const source = (
  from: number,
  to: number,
  at: number,
  uri: Source['uri'] = 'a'
): Source => ({
  uri,
  inUs: from * SECOND,
  outUs: to * SECOND,
  offsetUs: at * SECOND,
})

const word = (text: string, start: number, end: number) => ({
  text,
  startUs: Math.round(start * SECOND),
  endUs: Math.round(end * SECOND),
})

const segment = (...words: CaptionSegment['words'][number][]) => ({
  text: words.map((entry) => entry.text).join(' '),
  startUs: words.at(0)!.startUs,
  endUs: words.at(-1)!.endUs,
  words,
})

const said = {
  a: [
    word('one', 1, 1.5),
    word('two', 2, 2.5),
    word('three', 3, 3.5),
    word('four', 4, 4.5),
  ],
  b: [word('five', 1, 1.5)],
}

const recognizer = () => {
  const asked: Source[][] = []
  return {
    asked,
    listen: async (sources: Source[]) => {
      asked.push(sources)
      return sources.flatMap((entry) => {
        const byUs = entry.offsetUs - entry.inUs
        const words = said[entry.uri]
          .filter(
            (item) => item.startUs >= entry.inUs && item.startUs < entry.outUs
          )
          .map((item) => ({
            text: item.text,
            startUs: item.startUs + byUs,
            endUs: item.endUs + byUs,
          }))
        return words.length > 0 ? [segment(...words)] : []
      })
    },
  }
}

const shelf = () => {
  const files = new Map<string, readonly SpeechRun[]>()
  return {
    files,
    load: async (entry: Source) => files.get(entry.uri) ?? [],
    save: (entry: Source, runs: readonly SpeechRun[]) => {
      files.set(entry.uri, runs)
    },
  }
}

describe('recognizeSpeech', () => {
  test('recognizes a source once and gives the same words wherever the clip moves', async () => {
    const files = shelf()
    const heard = recognizer()
    const run = (at: number) =>
      recognizeSpeech({
        ...files,
        listen: heard.listen,
        settings: 'es',
        sources: [source(0, 5, at)],
      })
    const first = await run(10)
    expect(first?.[0]?.words[0]).toEqual(word('one', 11, 11.5))
    expect(await run(10)).toEqual(first)
    expect((await run(3))?.[0]?.words[0]).toEqual(word('one', 4, 4.5))
    expect(heard.asked.length).toBe(1)
  })

  test('only listens to the clips it does not know, in timeline order', async () => {
    const files = shelf()
    const heard = recognizer()
    const run = (sources: Source[]) =>
      recognizeSpeech({
        ...files,
        listen: heard.listen,
        settings: 'es',
        sources,
      })
    await run([source(0, 5, 0)])
    const mixed = await run([
      source(0, 3, 0, 'b'),
      source(0, 5, 2),
      source(0, 2, 7, 'b'),
    ])
    expect(heard.asked[1]?.map((entry) => entry.uri)).toEqual(['b', 'b'])
    expect(mixed?.map((entry) => [entry.text, entry.startUs])).toEqual([
      ['five', SECOND],
      ['one two three four', 3 * SECOND],
      ['five', 8 * SECOND],
    ])
  })

  test('times the words of a sped-up clip where they are heard', async () => {
    const files = shelf()
    const heard = recognizer()
    const run = () =>
      recognizeSpeech({
        ...files,
        listen: heard.listen,
        settings: 'es',
        sources: [{ ...source(1, 5, 10), speed: 2 }, source(1, 5, 12)],
      })
    const first = await run()
    expect(first?.map((entry) => entry.words.slice(0, 2))).toEqual([
      [word('one', 10, 10.25), word('two', 10.5, 10.75)],
      [word('one', 12, 12.5), word('two', 13, 13.5)],
    ])
    expect(await run()).toEqual(first)
    expect(heard.asked.length).toBe(1)
  })

  test('another language, a fresh run and new media are recognized again', async () => {
    const files = shelf()
    const heard = recognizer()
    const run = (settings: string, fresh = false) =>
      recognizeSpeech({
        ...files,
        listen: heard.listen,
        settings,
        fresh,
        sources: [source(0, 5, 0)],
      })
    await run('es')
    await run('en')
    await run('es', true)
    expect(heard.asked.length).toBe(3)
    await run('en')
    await run('es')
    expect(heard.asked.length).toBe(3)
    expect(files.files.get('a')?.length).toBe(2)
  })

  test('keeps nothing from a run that was cancelled, failed or heard nothing', async () => {
    const files = shelf()
    const run = (listen: () => Promise<CaptionSegment[] | null>) =>
      recognizeSpeech({
        ...files,
        listen,
        settings: 'es',
        sources: [source(0, 5, 0)],
      })
    expect(await run(async () => null)).toBeNull()
    expect(await run(async () => [])).toEqual([])
    expect(
      await run(() => Promise.reject(new Error('Busy'))).catch(
        (error: Error) => error.message
      )
    ).toBe('Busy')
    expect(files.files.size).toBe(0)
  })
})

const whole: SpeechRun = {
  settings: 'es',
  inUs: 0,
  outUs: 5 * SECOND,
  segments: [segment(...said.a)],
}

const wholeCut = (from: number, to: number) =>
  recallSpeech([whole], 'es', source(from, to, 0))

describe('recallSpeech', () => {
  test('cuts the words of a longer run where the clip was cut', () => {
    const pieces = [source(0, 2, 0), source(2.5, 5, 2)].map((piece) =>
      recallSpeech([whole], 'es', piece)
    )
    expect(pieces).toEqual([
      [segment(word('one', 1, 1.5))],
      [segment(word('three', 2.5, 3), word('four', 3.5, 4))],
    ])
  })

  test('gives a word that crosses a cut to the clip where it starts', () => {
    expect(wholeCut(0, 1.2)).toEqual([segment(word('one', 1, 1.2))])
    expect(wholeCut(1.2, 1.8)).toEqual([])
  })

  test('prefers the run of exactly that clip and refuses a longer clip', () => {
    const own = {
      ...whole,
      outUs: 2 * SECOND,
      segments: [segment(word('uno', 1, 1.5))],
    }
    const exact = recallSpeech([whole, own], 'es', source(0, 2, 0))
    expect(exact?.[0]?.text).toBe('uno')
    expect(recallSpeech([own], 'es', source(0, 5, 0))).toBeNull()
  })

  test('refuses to cut text without word times', () => {
    const untimed = {
      ...whole,
      segments: [{ ...segment(...said.a), words: [] }],
    }
    expect(recallSpeech([untimed], 'es', source(0, 2, 0))).toBeNull()
    expect(recallSpeech([untimed], 'es', source(0, 5, 0))?.length).toBe(1)
  })

  test('keeps the exact end of a word inside its clip', () => {
    const open = { ...word('one', 1, 4), exactEndUs: SECOND }
    const run = { ...whole, segments: [segment(open)] }
    expect(recallSpeech([run], 'es', source(0.5, 2, 1))?.[0]?.words).toEqual([
      { ...word('one', 1.5, 2.5), exactEndUs: 1.5 * SECOND },
    ])
  })
})

const saidOnes = (inUs: number, words: number): SpeechRun => ({
  settings: 'es',
  inUs,
  outUs: inUs + SECOND,
  segments: [
    segment(...Array.from({ length: words }, () => word('one', 1, 1.5))),
  ],
})

describe('saved speech', () => {
  test('is read back only for the same media', () => {
    const runs = [saidOnes(0, 2)]
    const json = encodeSpeechRuns('v1', runs)
    expect(decodeSpeechRuns(json, 'v1')).toEqual(runs)
    expect(decodeSpeechRuns(json, 'v2')).toEqual([])
  })

  test('is ignored when it is damaged', () => {
    const json = encodeSpeechRuns('v1', [saidOnes(0, 2)])
    const damaged = [
      '',
      'null',
      json.slice(0, -10),
      json.replace('"endUs":1500000', '"endUs":"1500000"'),
      json.replace('"text"', '"tex"'),
    ]
    expect(damaged.map((text) => decodeSpeechRuns(text, 'v1'))).toEqual(
      damaged.map(() => [])
    )
  })

  test('drops the oldest runs over the limit but never the newest', () => {
    const saved = [saidOnes(1, 9_000), saidOnes(2, 9_000), saidOnes(3, 9_000)]
    const kept = rememberSpeech(saved, [saidOnes(0, 1_000)])
    expect(kept.map((entry) => entry.inUs)).toEqual([0, 1, 2])
    expect(rememberSpeech(saved, [saidOnes(0, 30_000)]).length).toBe(1)
  })
})
