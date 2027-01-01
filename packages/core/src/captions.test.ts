import { describe, expect, test } from 'bun:test'
import {
  setAudioTrackMuted,
  setClipVolume,
  setMainTrackMuted,
} from './audio.ts'
import {
  addCaptionCues,
  addCaptions,
  CAPTION_LAYOUTS,
  CAPTION_OPTIONS,
  CAPTION_STYLE_IDS,
  CAPTION_STYLES,
  type CaptionSegment,
  captionHighlightOf,
  captionSources,
  captionsInOrder,
  captionStyleOf,
  type CaptionWord,
  highlightCaptions,
  isCaption,
  removeCaptions,
  restyleCaptions,
  splitCaptions,
} from './captions.ts'
import { extractClipAudio } from './extract-audio.ts'
import {
  imageAsset,
  projectWith,
  textOverlay,
  videoAsset,
} from './fixtures.test-support.ts'
import { decodeProject, encodeProject } from './project-file.ts'
import { MIN_TEXT_US } from './text.ts'

const timedWords = (text: string, startUs = 0, wordUs = 300_000) =>
  text.split(' ').map((word, index) => ({
    text: word,
    startUs: startUs + index * wordUs,
    endUs: startUs + (index + 1) * wordUs,
  }))

const segment = (words: CaptionWord[]): CaptionSegment => ({
  text: words.map((word) => word.text).join(' '),
  startUs: words.at(0)?.startUs ?? 0,
  endUs: words.at(-1)?.endUs ?? 0,
  words,
})

const spoken = (text: string, startUs = 0, wordUs = 300_000) =>
  segment(timedWords(text, startUs, wordUs))

const lineLengths = (text: string) => text.split('\n').map((l) => l.length)

describe('splitCaptions', () => {
  test('a short phrase becomes one single-line caption timed to its words', () => {
    expect(splitCaptions([spoken('Hola a todos', 1_000_000)])).toMatchObject([
      { text: 'Hola a todos', startUs: 1_000_000, endUs: 1_900_000 },
    ])
  })

  test('no speech gives no captions', () => {
    expect(splitCaptions([])).toEqual([])
    expect(
      splitCaptions([{ text: '  ', startUs: 0, endUs: 1_000_000, words: [] }])
    ).toEqual([])
  })

  test('long speech is cut into captions of at most two lines of 32 characters', () => {
    const text =
      'esta es una frase bastante larga que no cabe de ninguna manera en una sola línea de subtítulos y tiene que repartirse en varias partes'
    const cues = splitCaptions([spoken(text, 0, 120_000)])

    expect(cues.length).toBeGreaterThan(1)
    for (const cue of cues) {
      const lengths = lineLengths(cue.text)
      expect(lengths.length).toBeLessThanOrEqual(2)
      for (const length of lengths) expect(length).toBeLessThanOrEqual(32)
    }
    expect(cues.map((cue) => cue.text.replace('\n', ' ')).join(' ')).toBe(text)
  })

  test('two lines are balanced instead of filling the first one', () => {
    const cues = splitCaptions(
      [spoken('one two three four five six seven eight nine ten', 0, 100_000)],
      CAPTION_LAYOUTS.multiLine
    )

    expect(cues.map((cue) => cue.text)).toMatchObject([
      'one two three four five\nsix seven eight nine ten',
    ])
  })

  test('a two-line caption prefers to break after a comma', () => {
    const cues = splitCaptions([
      spoken('Hoy hace calor, así que vamos a la playa', 0, 100_000),
    ])

    expect(cues.map((cue) => cue.text)).toMatchObject([
      'Hoy hace calor,\nasí que vamos a la playa',
    ])
  })

  test('no caption lasts longer than three seconds', () => {
    const cues = splitCaptions([
      spoken('uno dos tres cuatro cinco seis siete ocho', 0, 800_000),
    ])

    for (const cue of cues)
      expect(cue.endUs - cue.startUs).toBeLessThanOrEqual(
        CAPTION_OPTIONS.maxDurationUs
      )
    expect(cues.map((cue) => cue.text)).toMatchObject([
      'uno dos tres',
      'cuatro cinco seis',
      'siete ocho',
    ])
  })

  test('a long pause starts a new caption', () => {
    const cues = splitCaptions([
      segment([...timedWords('Hola', 0), ...timedWords('adiós', 2_000_000)]),
    ])

    expect(cues).toMatchObject([
      { text: 'Hola', startUs: 0, endUs: 500_000 },
      { text: 'adiós', startUs: 2_000_000, endUs: 2_500_000 },
    ])
  })

  test('Spanish questions and exclamations start a new caption', () => {
    const cues = splitCaptions([
      spoken(
        'Hoy vamos a probar la receta. ¿Estáis listos? ¡Empezamos ya!',
        0,
        150_000
      ),
    ])

    expect(cues.map((cue) => cue.text)).toMatchObject([
      'Hoy vamos a probar la receta.',
      '¿Estáis listos? ¡Empezamos ya!',
    ])
  })

  test('a short sentence is kept with the next one rather than flashing alone', () => {
    const cues = splitCaptions([spoken('Sí. Claro que sí', 0, 200_000)])

    expect(cues.map((cue) => cue.text)).toEqual(['Sí. Claro que sí'])
  })

  test('decimal and thousands separators inside numbers do not end a sentence', () => {
    const cues = splitCaptions([
      spoken(
        'Cuesta 3,5 euros y vendimos 1.000 unidades en total hoy',
        0,
        150_000
      ),
    ])

    expect(cues.map((cue) => cue.text)).toMatchObject([
      'Cuesta 3,5 euros y vendimos\n1.000 unidades en total hoy',
    ])
  })

  test('a word longer than a line gets a line of its own', () => {
    const long = 'supercalifragilisticoespialidoso-extra'
    const cues = splitCaptions([spoken(`a ${long} b`, 0, 300_000)])

    expect(cues.map((cue) => cue.text)).toEqual([`a\n${long}`, 'b'])
  })

  test('segments without word timings are spread by length', () => {
    const cues = splitCaptions(
      [{ text: 'ab cdef', startUs: 1_000_000, endUs: 1_800_000, words: [] }],
      { ...CAPTION_OPTIONS, maxWords: 1, minGapUs: 0, minDurationUs: 0 }
    )

    expect(cues).toMatchObject([
      { text: 'ab', startUs: 1_000_000, endUs: 1_300_000 },
      { text: 'cdef', startUs: 1_300_000, endUs: 1_800_000 },
    ])
  })

  test('interpolated words still respect the duration limit', () => {
    const text = Array.from({ length: 20 }, (_, index) => `w${index}`).join(' ')
    const cues = splitCaptions([
      { text, startUs: 0, endUs: 10_000_000, words: [] },
    ])

    expect(cues.length).toBeGreaterThanOrEqual(4)
    for (const cue of cues)
      expect(cue.endUs - cue.startUs).toBeLessThanOrEqual(3_000_000)
  })

  test('very short captions last a minimum and keep a gap before the next', () => {
    const cues = splitCaptions([
      segment([
        { text: 'Ya.', startUs: 0, endUs: 100_000 },
        { text: 'Vale', startUs: 1_200_000, endUs: 1_300_000 },
        { text: 'bien.', startUs: 1_300_000, endUs: 1_400_000 },
        { text: 'Hecho', startUs: 2_500_000, endUs: 2_600_000 },
      ]),
    ])

    expect(cues).toMatchObject([
      { text: 'Ya.', startUs: 0, endUs: 500_000 },
      { text: 'Vale bien.', startUs: 1_200_000, endUs: 1_700_000 },
      { text: 'Hecho', startUs: 2_500_000, endUs: 3_000_000 },
    ])
  })

  test('a caption pushed by the previous one starts after the minimum gap', () => {
    const cues = splitCaptions(
      [
        segment([
          { text: 'Uno.', startUs: 0, endUs: 100_000 },
          { text: 'Dos', startUs: 400_000, endUs: 700_000 },
        ]),
      ],
      { ...CAPTION_OPTIONS, maxWords: 1 }
    )

    expect(cues[0]).toMatchObject({ text: 'Uno.', startUs: 0, endUs: 500_000 })
    expect(cues[1]?.startUs).toBe(580_000)
  })

  test('single-line options never wrap', () => {
    const cues = splitCaptions(
      [spoken('one two three four five six seven eight nine ten', 0, 100_000)],
      { ...CAPTION_OPTIONS, maxLines: 1 }
    )

    expect(cues.every((cue) => !cue.text.includes('\n'))).toBe(true)
    expect(cues.length).toBe(2)
  })
})

const single = (text: string) =>
  splitCaptions([spoken(text, 0)], CAPTION_LAYOUTS.singleLine)

describe('single-line captions', () => {
  test('show at most three words on one line, each group timed to its words', () => {
    expect(single('hoy vamos a la playa con mis amigos')).toMatchObject([
      { text: 'hoy vamos a', startUs: 0, endUs: 900_000 },
      { text: 'la playa con', startUs: 900_000, endUs: 1_800_000 },
      { text: 'mis amigos', startUs: 1_800_000, endUs: 2_400_000 },
    ])
  })

  test('a long word stands alone instead of wrapping', () => {
    const cues = single('extraordinariamente bonito día')

    expect(cues.map((cue) => cue.text)).toMatchObject([
      'extraordinariamente',
      'bonito día',
    ])
    expect(cues.every((cue) => !cue.text.includes('\n'))).toBe(true)
  })

  test('a pause starts a new group', () => {
    const words = [...timedWords('hola', 0), ...timedWords('amigos', 1_000_000)]

    expect(
      splitCaptions([segment(words)], CAPTION_LAYOUTS.singleLine).map(
        (cue) => cue.text
      )
    ).toEqual(['hola', 'amigos'])
  })
})

describe('captionSources', () => {
  test('lists the audible video clips with their place on the timeline', () => {
    const project = setClipVolume(
      projectWith(
        videoAsset('a', 2_000_000),
        imageAsset('photo'),
        videoAsset('b', 4_000_000),
        videoAsset('c', 1_000_000)
      ),
      'clip-c',
      0
    )

    expect(captionSources(project)).toMatchObject([
      {
        clipId: 'clip-a',
        uri: 'file:///media/a.mp4',
        inUs: 0,
        outUs: 2_000_000,
        offsetUs: 0,
      },
      {
        clipId: 'clip-b',
        uri: 'file:///media/b.mp4',
        inUs: 0,
        outUs: 4_000_000,
        offsetUs: 5_000_000,
      },
    ])
  })

  test('hears a sped-up clip and skips a reversed one', () => {
    const project = projectWith(
      videoAsset('a', 2_000_000),
      videoAsset('b', 2_000_000)
    )
    const changed = {
      ...project,
      clips: project.clips.map((clip) =>
        clip.id === 'clip-a'
          ? { ...clip, speed: 2 }
          : { ...clip, reversed: { assetId: 'r', inUs: 0, outUs: 2_000_000 } }
      ),
    }

    expect(captionSources(changed)).toMatchObject([
      { clipId: 'clip-a', inUs: 0, outUs: 2_000_000, offsetUs: 0, speed: 2 },
    ])
  })

  test('hears the voice extracted from a clip, in timeline order, and no music', () => {
    const extracted = extractClipAudio(
      projectWith(videoAsset('a', 2_000_000), videoAsset('b', 3_000_000)),
      'clip-a',
      'voice'
    )
    const project = {
      ...extracted,
      audioClips: extracted.audioClips.flatMap((voice) => [
        { ...voice, id: 'music', track: 1, voice: false },
        voice,
      ]),
    }

    expect(captionSources(project).map((source) => source.clipId)).toEqual([
      'voice',
      'clip-b',
    ])
    expect(
      captionSources(setAudioTrackMuted(project, 0, true)).map(
        (source) => source.clipId
      )
    ).toEqual(['clip-b'])
  })

  test('a muted main track still transcribes its original audio', () => {
    const project = projectWith(videoAsset('a', 2_000_000))

    expect(captionSources(setMainTrackMuted(project, true))).toEqual(
      captionSources(project)
    )
  })
})

const titled = () => ({
  ...projectWith(videoAsset('a', 10_000_000)),
  texts: [textOverlay('title', 0, 1_000_000)],
})

const ids = (index: number) => `cap-${index}`

const captioned = () =>
  addCaptions(
    titled(),
    [spoken('Hola a todos', 0), spoken('y adiós', 2_000_000)],
    'classic',
    ids
  )

describe('addCaptions', () => {
  test('adds styled captions in the captions group next to the other texts', () => {
    const project = addCaptions(
      titled(),
      [spoken('Hola a todos', 1_000_000)],
      'classic',
      ids
    )

    expect(project.texts.map((text) => text.id)).toEqual(['title', 'cap-0'])
    expect(project.texts[1]).toMatchObject({
      id: 'cap-0',
      text: 'Hola a todos',
      startUs: 1_000_000,
      endUs: 1_900_000,
      x: 0.5,
      ...CAPTION_STYLES.classic,
      keyframes: [],
      group: 'captions',
    })
  })

  test('generating again replaces the previous captions', () => {
    const first = addCaptions(titled(), [spoken('Hola', 0)], 'classic', ids)
    const second = addCaptions(
      first,
      [spoken('Adiós amigos', 2_000_000)],
      'bold',
      (index) => `new-${index}`
    )

    expect(second.texts.map((text) => text.id)).toEqual(['title', 'new-0'])
    expect(second.texts[1]?.color).toBe(CAPTION_STYLES.bold.color)
  })

  test('captions are cut at the end of the project', () => {
    const project = addCaptions(
      titled(),
      [spoken('al final del todo', 9_500_000), spoken('fuera', 11_000_000)],
      'classic',
      ids
    )
    const captions = project.texts.filter(isCaption)

    expect(captions.map((text) => [text.startUs, text.endUs])).toEqual([
      [9_500_000, 10_000_000],
    ])
  })

  test('no speech and no previous captions changes nothing', () => {
    const project = titled()

    expect(addCaptions(project, [], 'classic', ids)).toBe(project)
  })

  test('captions survive a save and load', () => {
    const project = addCaptions(titled(), [spoken('Hola', 0)], 'bold', ids)

    expect(decodeProject(encodeProject(project))).toEqual({
      _tag: 'Ok',
      project,
      migratedFrom: null,
    })
  })
})

describe('addCaptionCues', () => {
  test('keeps imported cues as they are, line breaks included', () => {
    const project = addCaptionCues(
      titled(),
      [
        { text: 'Hola\na todos', startUs: 1_000_000, endUs: 4_500_000 },
        { text: 'Adiós', startUs: 5_000_000, endUs: 6_000_000 },
      ],
      'clean',
      ids
    )

    expect(
      project.texts
        .filter(isCaption)
        .map((text) => [text.text, text.startUs, text.endUs, text.color])
    ).toEqual([
      ['Hola\na todos', 1_000_000, 4_500_000, CAPTION_STYLES.clean.color],
      ['Adiós', 5_000_000, 6_000_000, CAPTION_STYLES.clean.color],
    ])
  })

  test('a cue shorter than a text can be lasts the minimum', () => {
    const project = addCaptionCues(
      titled(),
      [{ text: 'Ya', startUs: 2_000_000, endUs: 2_100_000 }],
      'classic',
      ids
    )

    expect(project.texts[1]?.endUs).toBe(2_000_000 + MIN_TEXT_US)
  })

  test('keeps existing captions when no cue fits the project', () => {
    const project = captioned()

    expect(addCaptionCues(project, [], 'classic', ids)).toBe(project)
    expect(
      addCaptionCues(
        project,
        [
          { text: 'Outside', startUs: 10_000_000, endUs: 11_000_000 },
          { text: 'Instant', startUs: 3_000_000, endUs: 3_000_000 },
          { text: 'Negative', startUs: -1, endUs: 1_000_000 },
          { text: ' ', startUs: 1_000_000, endUs: 2_000_000 },
        ],
        'classic',
        ids
      )
    ).toBe(project)
  })

  test('keeps overlapping cues and clips their end to the project', () => {
    const project = addCaptionCues(
      titled(),
      [
        { text: 'First', startUs: 8_000_000, endUs: 9_000_000 },
        { text: 'Second', startUs: 8_500_000, endUs: 12_000_000 },
      ],
      'classic',
      ids
    )

    expect(
      project.texts.filter(isCaption).map((text) => [text.startUs, text.endUs])
    ).toEqual([
      [8_000_000, 9_000_000],
      [8_500_000, 10_000_000],
    ])
  })
})

describe('captionsInOrder', () => {
  test('lists only the captions, by start time', () => {
    const project = projectWith(videoAsset('a', 10_000_000))
    const texts = [
      {
        ...textOverlay('late', 3_000_000, 4_000_000),
        group: 'captions' as const,
      },
      textOverlay('title', 0, 1_000_000),
      {
        ...textOverlay('early', 1_000_000, 2_000_000),
        group: 'captions' as const,
      },
    ]

    expect(
      captionsInOrder({ ...project, texts }).map((text) => text.id)
    ).toEqual(['early', 'late'])
  })
})

describe('restyleCaptions', () => {
  test('restyles every caption and leaves other texts alone', () => {
    const before = captioned()
    const after = restyleCaptions(before, 'bold')

    expect(after.texts[0]).toBe(before.texts[0])
    for (const caption of after.texts.filter(isCaption))
      expect(caption).toMatchObject(CAPTION_STYLES.bold)
    expect(captionStyleOf(after)).toBe('bold')
  })

  test('the same style returns the same project', () => {
    const project = captioned()

    expect(restyleCaptions(project, 'classic')).toBe(project)
  })

  test('the style of hand-edited captions is unknown', () => {
    const project = captioned()
    const edited = {
      ...project,
      texts: project.texts.map((text) =>
        isCaption(text) ? { ...text, color: '#ff453a' } : text
      ),
    }

    expect(captionStyleOf(project)).toBe('classic')
    expect(captionStyleOf(edited)).toBeNull()
    expect(captionStyleOf(titled())).toBeNull()
  })
})

describe('spoken word styles', () => {
  test('every style is recognized after wearing it', () => {
    expect(
      CAPTION_STYLE_IDS.map((style) =>
        captionStyleOf(restyleCaptions(captioned(), style))
      )
    ).toEqual([...CAPTION_STYLE_IDS])
  })

  test('going back to a plain style drops the highlight, font and outline', () => {
    const project = captioned()
    const back = restyleCaptions(restyleCaptions(project, 'impact'), 'classic')
    expect(back).toEqual(project)
  })

  test('the chosen color outlives new captions but not another style', () => {
    const red = highlightCaptions(
      restyleCaptions(captioned(), 'karaoke'),
      '#ff453a'
    )
    const again = addCaptions(red, [spoken('Otra vez', 0)], 'karaoke', ids)
    expect(captionHighlightOf(again)).toBe('#ff453a')
    expect(captionStyleOf(again)).toBe('karaoke')
    expect(captionHighlightOf(restyleCaptions(again, 'neon'))).toBe(
      CAPTION_STYLES.neon.highlight
    )
    expect(highlightCaptions(red, '#ff453a')).toBe(red)
  })

  test('a spoken word style stops the loops and reveals that would hide it', () => {
    const project = captioned()
    const typed = {
      ...project,
      texts: project.texts.map((text) => ({
        ...text,
        animIn: { kind: 'typewriter', durationUs: 900_000 } as const,
        animOut: { kind: 'fade', durationUs: 200_000 } as const,
        animLoop: { kind: 'pulse', speed: 1 } as const,
      })),
    }
    const caption = restyleCaptions(typed, 'karaoke').texts.find(isCaption)
    expect(caption?.animIn.kind).toBe('none')
    expect(caption?.animOut.kind).toBe('fade')
    expect(caption).not.toHaveProperty('animLoop')
  })
})

describe('removeCaptions', () => {
  test('removes only the captions', () => {
    expect(removeCaptions(captioned()).texts.map((text) => text.id)).toEqual([
      'title',
    ])
  })

  test('without captions it returns the same project', () => {
    const project = projectWith(videoAsset('a', 1_000_000))

    expect(removeCaptions(project)).toBe(project)
  })
})
