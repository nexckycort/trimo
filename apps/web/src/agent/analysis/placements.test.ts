import { expect, test } from 'bun:test'
import { threeClips } from '@/editor/timeline/fixtures.test-support'
import { transcriptClips } from './placements'

test('maps trimmed words through speed, overlaps, repeated clips, reversed media and audio placements', () => {
  const base = threeClips()
  const first = base.clips[0]!
  const project = {
    ...base,
    clips: [
      {
        ...first,
        inUs: 500000,
        outUs: 1500000,
        speed: 2,
        transition: { kind: 'wipe' as const, durationUs: 100000 },
      },
      {
        ...first,
        id: 'repeat',
        reversed: { assetId: 'backwards', inUs: 0, outUs: 2000000 },
      },
    ],
    audioClips: [
      {
        ...base.audioClips[0]!,
        assetId: first.assetId,
        inUs: 800000,
        outUs: 900000,
        startUs: 5000000,
      },
    ],
  }
  const words = [
    { text: 'one', startUs: 300000, endUs: 850000 },
    { text: 'two', startUs: 1000000, endUs: 1600000 },
  ]
  expect(transcriptClips(project, first.assetId, words)).toEqual([
    {
      clipId: first.id,
      words: [
        { wordIndex: 0, startUs: 0, endUs: 175000 },
        { wordIndex: 1, startUs: 250000, endUs: 500000 },
      ],
    },
    {
      clipId: 'repeat',
      words: [
        { wordIndex: 1, startUs: 800000, endUs: 1400000 },
        { wordIndex: 0, startUs: 1550000, endUs: 2100000 },
      ],
    },
    {
      clipId: project.audioClips[0]!.id,
      words: [{ wordIndex: 0, startUs: 5000000, endUs: 5050000 }],
    },
  ])
  expect(transcriptClips(project, 'backwards', words)[0]?.words[0]).toEqual({
    wordIndex: 0,
    startUs: 700000,
    endUs: 1250000,
  })
})
