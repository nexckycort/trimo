import { expect, test } from 'bun:test'
import {
  addAudioClip,
  addFilterSegment,
  addImported,
  addKeyframe,
  addOverlay,
  addText,
  createProject,
  DECORATION_FONT,
  decorationGlyph,
  NEUTRAL_ADJUSTMENTS,
  type Project,
} from '@trimo/core'
import { Schema } from 'effect'
import { applyEdits } from './apply-edits.ts'
import { compileTimeline } from './compile-timeline.ts'
import { AgentError } from './errors.ts'
import { audioAsset, videoAsset } from './fixtures.test-support.ts'
import { summarizeProject } from './summary.ts'
import { TimelineSpec } from './timeline-spec.ts'

const asset = videoAsset('a', 'media/a.mp4', 1920, 1080)
const project = addImported(
  createProject({ id: 'p', name: 'P', now: 0 }),
  [asset],
  () => 'clip'
)

test('a timeline sets the box of new and existing texts', () => {
  const box = { color: '#ffd60a', radius: 0.5, lines: true }
  const compiled = compileTimeline(addText(project, 't', 0, 'Old'), {
    clips: [{ id: 'clip' }],
    texts: [
      { id: 't', text: 'Old', startUs: 0, box },
      { text: 'New', startUs: 0, box },
    ],
  })

  expect(compiled.filter((op) => op.op.endsWith('_text'))).toMatchObject([
    { op: 'update_text', style: { box } },
    { op: 'add_text', box },
  ])
})

test('compiling a summarized timeline leaves the project unchanged', () => {
  const summary = summarizeProject(project)
  const ops = compileTimeline(project, {
    clips: summary.clips.map((clip) => ({
      id: clip.id,
      inUs: clip.inUs,
      outUs: clip.outUs,
      speed: clip.speed,
      volume: clip.volume,
    })),
  })
  const outcome = applyEdits(project, ops, {
    media: () => asset,
    newId: () => 'generated',
  })
  expect(outcome._tag).toBe('Applied')
  if (outcome._tag === 'Applied') expect(outcome.project).toEqual(project)
})

test('compiling a reordered timeline emits matching move operations', () => {
  const withTwo = addImported(
    project,
    [{ ...asset, id: 'b', uri: 'media/b.mp4' }],
    () => 'second'
  )
  expect(
    compileTimeline(withTwo, {
      clips: [{ id: 'second' }, { id: 'clip' }],
    }).filter((op) => op.op === 'move_clip')
  ).toEqual([
    { op: 'move_clip', clipId: 'second', toIndex: 0 },
    { op: 'move_clip', clipId: 'clip', toIndex: 1 },
  ])
})

test('round trips every declared lane', () => {
  const source = addFilterSegment(
    addAudioClip(
      addText(
        addOverlay(project, asset, 'overlay', 500_000),
        'title',
        0,
        'Hello'
      ),
      audioAsset('audio', asset.uri),
      'audio-clip',
      0
    ),
    'filter',
    1_000_000,
    'warm'
  )
  const summary = summarizeProject(source)
  const spec = {
    clips: summary.clips.map((clip) => ({
      id: clip.id,
      inUs: clip.inUs,
      outUs: clip.outUs,
    })),
    overlays: summary.overlays.map((item) => ({
      id: item.id,
      startUs: item.startUs,
      inUs: item.inUs,
      outUs: item.outUs,
      transform: item.transform,
      volume: item.volume,
    })),
    texts: summary.texts.map((item) => ({
      id: item.id,
      text: item.text,
      startUs: item.startUs,
      endUs: item.endUs,
      x: item.x,
      y: item.y,
      size: item.size,
      color: item.color,
      font: item.font,
      align: item.align,
    })),
    audio: summary.audio.map((item) => ({
      id: item.id,
      startUs: item.startUs,
      inUs: item.inUs,
      outUs: item.outUs,
      track: item.track,
      volume: item.volume,
    })),
    filters: summary.filters.map((item) => ({
      id: item.id,
      kind: item.kind,
      startUs: item.startUs,
      endUs: item.endUs,
      intensity: item.intensity,
    })),
  }
  const result = applyEdits(source, compileTimeline(source, spec), {
    media: () => asset,
    newId: () => 'new',
  })
  expect(result._tag).toBe('Applied')
  if (result._tag === 'Applied')
    expect(summarizeProject(result.project)).toEqual(summary)
})

test('round trips keyframed clips and texts without adding start keyframes', () => {
  const keyed = addKeyframe(
    addKeyframe(
      addText(project, 'title', 0, 'Hello'),
      { kind: 'clip', id: 'clip' },
      4_000_000
    ),
    { kind: 'text', id: 'title' },
    3_000_000
  )
  const summary = summarizeProject(keyed)
  const result = applyEdits(
    keyed,
    compileTimeline(keyed, {
      clips: summary.clips.map((clip) => ({
        id: clip.id,
        inUs: clip.inUs,
        outUs: clip.outUs,
        transform: clip.transform,
      })),
      texts: summary.texts.map((item) => ({
        id: item.id,
        text: item.text,
        startUs: item.startUs,
        endUs: item.endUs,
        x: item.x,
        y: item.y,
        size: item.size,
      })),
    }),
    { media: () => asset, newId: () => 'generated' }
  )
  expect(result._tag).toBe('Applied')
  if (result._tag === 'Applied') {
    expect(result.project.clips[0]?.keyframes).toHaveLength(1)
    expect(result.project.texts[0]?.keyframes).toHaveLength(1)
  }
})

test('rejects changed base transforms on keyframed items', () => {
  const keyed = addKeyframe(
    addKeyframe(
      addText(project, 'title', 0, 'Hello'),
      { kind: 'clip', id: 'clip' },
      4_000_000
    ),
    { kind: 'text', id: 'title' },
    3_000_000
  )
  expect(() =>
    compileTimeline(keyed, {
      clips: [{ id: 'clip', transform: { scale: 2 } }],
    })
  ).toThrow('update its transform with set_keyframe')
  expect(() =>
    compileTimeline(keyed, {
      clips: [],
      texts: [{ id: 'title', text: 'Hello', startUs: 0, x: 0.8 }],
    })
  ).toThrow('update its placement with set_keyframe')
})

test('compiles audio fades, filter ranges and clip effect intensity', () => {
  const ops = compileTimeline(project, {
    clips: [
      {
        media: { assetId: 'asset' },
        effect: 'zoomPulse',
        effectIntensity: 0.4,
      },
    ],
    audio: [
      {
        media: { assetId: 'audio' },
        startUs: 0,
        fadeInUs: 100,
        fadeOutUs: 200,
      },
    ],
    filters: [{ kind: 'warm', startUs: 0, endUs: 2_000_000, intensity: 0.3 }],
  })
  expect(ops).toContainEqual(
    expect.objectContaining({ op: 'set_clip_look', effectIntensity: 0.4 })
  )
  expect(ops).toContainEqual(
    expect.objectContaining({ op: 'add_audio', fadeInUs: 100, fadeOutUs: 200 })
  )
  expect(ops).toContainEqual(
    expect.objectContaining({
      op: 'add_filter_segment',
      endUs: 2_000_000,
      intensity: 0.3,
    })
  )
  const styled = compileTimeline(addText(project, 'title', 0, 'Before'), {
    clips: [],
    texts: [{ id: 'title', text: 'After', startUs: 0, color: '#ff0000' }],
  })
  expect(styled).toContainEqual(
    expect.objectContaining({
      op: 'update_text',
      textId: 'title',
      style: { color: '#ff0000' },
    })
  )
})

test('compiles clip, overlay and text fields declared by timeline specs', () => {
  const source = addText(
    addOverlay(project, asset, 'overlay', 500_000),
    'title',
    0,
    'Before'
  )
  const adjust = { ...NEUTRAL_ADJUSTMENTS, brightness: 0.2 }
  const ops = compileTimeline(source, {
    clips: [{ id: 'clip', adjust }],
    overlays: [
      {
        id: 'overlay',
        blend: 'screen',
        chroma: {
          color: '#00ff00',
          similarity: 0.4,
          smoothness: 0.2,
          spill: 0.1,
        },
        mask: { shape: 'circle', feather: 0.2, invert: true },
        adjust,
      },
    ],
    texts: [
      {
        id: 'title',
        text: 'After',
        startUs: 0,
        background: true,
        stroke: { color: '#000000', width: 0.2 },
        shadow: true,
        animIn: { kind: 'fade', durationUs: 250_000 },
        animOut: { kind: 'slideUp', durationUs: 300_000 },
      },
    ],
  })
  expect(ops).toContainEqual({ op: 'set_clip_look', clipId: 'clip', adjust })
  expect(ops).toContainEqual(
    expect.objectContaining({
      op: 'update_overlay',
      overlayId: 'overlay',
      blend: 'screen',
      chroma: {
        color: '#00ff00',
        similarity: 0.4,
        smoothness: 0.2,
        spill: 0.1,
      },
      mask: { shape: 'circle', feather: 0.2, invert: true },
      adjust,
    })
  )
  expect(ops).toContainEqual(
    expect.objectContaining({
      op: 'update_text',
      textId: 'title',
      style: {
        background: true,
        stroke: { color: '#000000', width: 0.2 },
        shadow: true,
      },
      animIn: { kind: 'fade', durationUs: 250_000 },
      animOut: { kind: 'slideUp', durationUs: 300_000 },
    })
  )
})

test('compiles styling fields when timeline items are new', () => {
  const adjust = { ...NEUTRAL_ADJUSTMENTS, brightness: 0.4 }
  const ops = compileTimeline(project, {
    clips: [],
    overlays: [
      {
        id: 'new-overlay',
        media: { assetId: 'asset' },
        startUs: 0,
        blend: 'screen',
        adjust,
      },
    ],
    texts: [
      {
        id: 'new-title',
        text: 'New',
        startUs: 0,
        background: true,
        stroke: { color: '#000000', width: 0.3 },
        shadow: true,
        animIn: { kind: 'fade', durationUs: 200_000 },
        animOut: { kind: 'slideUp', durationUs: 300_000 },
      },
    ],
  })
  expect(ops).toContainEqual(
    expect.objectContaining({
      op: 'update_overlay',
      overlayId: 'new-overlay',
      blend: 'screen',
      adjust,
    })
  )
  expect(ops).toContainEqual(
    expect.objectContaining({
      op: 'add_text',
      id: 'new-title',
      background: true,
      stroke: { color: '#000000', width: 0.3 },
      shadow: true,
      animIn: { kind: 'fade', durationUs: 200_000 },
      animOut: { kind: 'slideUp', durationUs: 300_000 },
    })
  )
})

test('uses an invalid agent error for an unknown clip without media', () =>
  expect(() =>
    compileTimeline(project, { clips: [{ id: 'missing' }] })
  ).toThrow(AgentError))

test('uses invalid agent errors when new overlays or audio omit media', () => {
  const overlay = Schema.decodeUnknownSync(TimelineSpec)({
    clips: [],
    overlays: [{ id: 'missing-overlay' }],
  })
  const audio = Schema.decodeUnknownSync(TimelineSpec)({
    clips: [],
    audio: [{ id: 'missing-audio' }],
  })
  expect(() => compileTimeline(project, overlay)).toThrow(AgentError)
  expect(() => compileTimeline(project, audio)).toThrow(AgentError)
})

test('a clip mask is placed after its flip, so it stays where the spec puts it', () => {
  const mask = {
    shape: 'circle',
    feather: 0.3,
    invert: false,
    x: 0.3,
    width: 0.8,
  } as const
  const ops = compileTimeline(project, {
    clips: [{ id: 'clip', flip: 'x', mask }],
  })
  const outcome = applyEdits(project, ops, {
    media: () => asset,
    newId: () => 'generated',
  })
  if (outcome._tag !== 'Applied') throw new Error('not applied')
  expect(outcome.project.clips[0]).toMatchObject({ flipX: true, mask })
  expect(summarizeProject(outcome.project).clips[0]).toMatchObject({ mask })
})

const withTextBlock = (): Project => {
  const base = ['star', 'top', 'low'].reduce(
    (next, id) => addText(next, id, 0, id),
    project
  )
  return {
    ...base,
    texts: base.texts.map((text, index) => ({
      ...text,
      y: 0.3 + index * 0.1,
      block: 'b',
      ...(text.id === 'star' && {
        font: DECORATION_FONT,
        text: decorationGlyph('star'),
      }),
    })),
  }
}

const recompiled = (
  from: Project,
  texts: ReturnType<typeof summarizeProject>['texts']
) => {
  const outcome = applyEdits(
    from,
    compileTimeline(
      from,
      Schema.decodeUnknownSync(TimelineSpec)({
        clips: from.clips.map((clip) => ({ id: clip.id })),
        texts,
      })
    ),
    { media: () => asset, newId: () => 'generated' }
  )
  if (outcome._tag !== 'Applied') throw new Error(outcome._tag)
  return outcome.project
}

test('a text block survives a round trip', () => {
  const block = withTextBlock()

  expect(recompiled(block, summarizeProject(block).texts)).toEqual(block)
})

test('the lead of a text block places and times it', () => {
  const block = withTextBlock()
  const moved = recompiled(
    block,
    summarizeProject(block).texts.map((text) =>
      text.id === 'top'
        ? { ...text, y: 0.5, startUs: 1_000_000, endUs: text.endUs + 1_000_000 }
        : text
    )
  )

  expect(moved.texts.map((text) => Number(text.y.toFixed(3)))).toEqual([
    0.4, 0.5, 0.6,
  ])
  expect(moved.texts.map((text) => text.startUs)).toEqual([
    1_000_000, 1_000_000, 1_000_000,
  ])
})

test('a text block stays while one of its texts is listed', () => {
  const block = withTextBlock()
  const listed = summarizeProject(block).texts.filter(
    (text) => text.id === 'top'
  )

  expect(recompiled(block, listed).texts).toHaveLength(3)
  expect(recompiled(block, []).texts).toEqual([])
})

test('rejects repeated item ids before replacing a timeline', () => {
  const two = addImported(project, [videoAsset('b')], () => 'second')
  expect(() =>
    compileTimeline(two, { clips: [{ id: 'clip' }, { id: 'clip' }] })
  ).toThrow('Id clip appears more than once')
  expect(() =>
    compileTimeline(two, {
      clips: [{ id: 'clip' }],
      texts: [{ id: 'clip', text: 'Title', startUs: 0 }],
    })
  ).toThrow('Id clip appears more than once')
})

test('generated ids avoid retained filters and explicit ids in later lanes', () => {
  const context = { media: () => asset, newId: () => 'generated' }
  const first = applyEdits(
    project,
    compileTimeline(project, {
      clips: [{ id: 'clip' }],
      filters: [{ kind: 'warm', startUs: 0 }],
    }),
    context
  )
  if (first._tag !== 'Applied') throw new Error(first.message)
  expect(first.project.filters?.[0]?.id).toBe('timeline-1')
  const next = compileTimeline(first.project, {
    clips: [{ id: 'clip' }, { media: { assetId: 'a' } }],
    texts: [
      { text: 'First', startUs: 0 },
      { id: 'timeline-2', text: 'Second', startUs: 0 },
    ],
  })
  expect(applyEdits(first.project, next, context)).toMatchObject({
    _tag: 'Applied',
    project: {
      clips: [{ id: 'clip' }, { id: 'timeline-3' }],
      texts: [{ id: 'timeline-4' }, { id: 'timeline-2' }],
      filters: [{ id: 'timeline-1' }],
    },
  })
})
