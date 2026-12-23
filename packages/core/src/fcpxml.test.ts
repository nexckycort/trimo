import { describe, expect, test } from 'bun:test'
import { addAudioClip, setAudioClipSpeed } from './audio.ts'
import { setClipSpeed } from './clip-timing.ts'
import { toEngineTimeline } from './engine.ts'
import { toFcpxml } from './fcpxml.ts'
import {
  audioAsset,
  imageAsset,
  projectWith,
  videoAsset,
} from './fixtures.test-support.ts'
import { addOverlay } from './overlays.ts'
import { addText } from './text.ts'
import { setTransition } from './transitions.ts'

const sample = () => {
  const base = projectWith(
    videoAsset('a', 4_000_000),
    videoAsset('b', 4_000_000),
    videoAsset('c', 2_000_000)
  )
  const project = [
    (p: typeof base) =>
      setTransition(p, 'clip-a', { kind: 'slideLeft', durationUs: 500_000 }),
    (p: typeof base) => setClipSpeed(p, 'clip-c', 2),
    (p: typeof base) =>
      addOverlay(p, imageAsset('logo'), 'overlay-1', 1_000_000),
    (p: typeof base) =>
      addAudioClip(p, audioAsset('music', 20_000_000), 'audio-1', 2_000_000),
    (p: typeof base) => addText(p, 'title-1', 500_000, 'Tom & "Jerry" <live>'),
  ].reduce((current, edit) => edit(current), base)
  return {
    ...project,
    clips: project.clips.map((clip) =>
      clip.id === 'clip-b' ? { ...clip, volume: 0.5 } : clip
    ),
  }
}

const convert = (project = sample()) =>
  toFcpxml(toEngineTimeline(project), {
    name: 'Sample & demo',
    mediaName: (uri) => uri.slice(uri.lastIndexOf('/') + 1),
  })

const wellFormed = (xml: string) => {
  const stack: string[] = []
  const body = xml.replace(/<\?[^>]*\?>|<!DOCTYPE[^>]*>/g, '')
  for (const match of body.matchAll(
    /<(\/?)([\w-]+)((?:\s+[\w-]+="[^"<]*")*)\s*(\/?)>/g
  )) {
    if (match[4]) continue
    if (match[1]) {
      if (stack.pop() !== match[2]) return false
      continue
    }
    stack.push(match[2] ?? '')
  }
  return stack.length === 0 && !/&(?!amp;|lt;|gt;|quot;)/.test(body)
}

describe('toFcpxml', () => {
  test('matches the golden file', async () => {
    const xml = convert()
    const file = Bun.file(`${import.meta.dir}/../fixtures/fcpxml/sample.fcpxml`)
    if (process.env.UPDATE_FIXTURES === '1') await Bun.write(file, xml)
    expect(xml).toBe(await file.text())
  })

  test('is well-formed XML with escaped names and text', () => {
    const xml = convert()
    expect(wellFormed(xml)).toBe(true)
    expect(xml).toContain('name="Sample &amp; demo"')
    expect(xml).toContain('Tom &amp; &quot;Jerry&quot; &lt;live&gt;')
  })

  test('lays the clips end to end and pads the spine to the project length', () => {
    const xml = convert()
    expect(xml).toContain('<sequence format="rFormat" duration="22s"')
    expect(xml).toContain(
      '<asset-clip ref="rAsset3" name="c" offset="15/2s" start="0s" duration="1s">'
    )
    expect(xml).toContain(
      '<gap name="Gap" offset="17/2s" start="0s" duration="27/2s"/>'
    )
  })

  test('turns every transition into a cross dissolve centred on the cut', () => {
    const xml = convert()
    const transitions = [
      ...xml.matchAll(
        /<transition name="Cross Dissolve" offset="([^"]+)" duration="([^"]+)">/g
      ),
    ]
    expect(transitions).toHaveLength(1)
    expect(transitions[0]?.[1]).toBe('53/15s')
    expect(transitions[0]?.[2]).toBe('1/2s')
    expect(xml).not.toContain('slideLeft')
  })

  test('connects overlays, titles and audio to the clip they start over', () => {
    const xml = convert()
    expect(xml).toContain('<video ref="rAsset4" name="logo" lane="1"')
    expect(xml).toContain(
      '<title ref="rTitle" name="Tom &amp; &quot;Jerry&quot; &lt;live&gt; - Basic Title" lane="2"'
    )
    expect(xml).toContain('name="music" lane="-1"')
  })

  test('writes volume as decibels and retimed clips as a linear time map', () => {
    const xml = convert()
    expect(xml).toContain('<adjust-volume amount="-6.021dB"/>')
    expect(xml).toContain('<timeMap>')
    expect(xml).toContain('interp="linear"')
  })

  test('a retimed audio clip maps its sped length onto its source range', () => {
    const xml = toFcpxml(
      toEngineTimeline(setAudioClipSpeed(sample(), 'audio-1', 2)),
      { name: 'Fast', mediaName: (uri) => uri.slice(uri.lastIndexOf('/') + 1) }
    )
    expect(xml).toMatch(
      /name="music" lane="-1"[^>]*start="0s">\s*<timeMap>\s*<timept time="0s" value="0s" interp="linear"\/>\s*<timept time="10s" value="20s"/
    )
  })

  test('snaps every time to a frame of the project rate', () => {
    const xml = convert()
    const denominators = [...xml.matchAll(/="-?\d+\/(\d+)s"/g)].map((match) =>
      Number(match[1])
    )
    expect(denominators.every((denominator) => 30 % denominator === 0)).toBe(
      true
    )
  })

  test('an empty timeline still gives a valid document', () => {
    const xml = toFcpxml(
      {
        ...toEngineTimeline(sample()),
        segments: [],
        texts: [],
        audio: [],
        overlays: [],
        durationUs: 0,
      },
      { name: 'Empty', mediaName: (uri) => uri }
    )
    expect(wellFormed(xml)).toBe(true)
    expect(xml).toContain('<spine/>')
  })
})
