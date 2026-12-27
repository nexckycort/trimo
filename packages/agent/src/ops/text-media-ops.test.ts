import { expect, test } from 'bun:test'
import { addImported, createProject, TEXT_TEMPLATES } from '@trimo/core'
import { Schema } from 'effect'
import { videoAsset } from '../fixtures.test-support.ts'
import { AddText, handleTextMedia, UpdateText } from './text-media-ops.ts'

const asset = videoAsset()
const project = addImported(
  createProject({ id: 'p', name: 'p', now: 0 }),
  [asset],
  () => 'clip'
)
const media = () => asset
const newId = () => 'new'

test('replace_media replaces a clip asset', () =>
  expect(
    handleTextMedia(
      project,
      {
        op: 'replace_media',
        target: { kind: 'clip', id: 'clip' },
        media: { assetId: 'b' },
      },
      () => videoAsset('b'),
      newId
    ).clips[0]?.assetId
  ).toBe('b'))
test('add_text adds a styled title', () =>
  expect(
    handleTextMedia(
      project,
      {
        op: 'add_text',
        text: 'Title',
        startUs: 0,
        id: 'title',
        color: '#ff0000',
      },
      media,
      newId
    ).texts[0]
  ).toMatchObject({ id: 'title', text: 'Title', color: '#ff0000' }))

test('update_text accepts flat style fields and applies stroke', () => {
  const withText = handleTextMedia(
    project,
    { op: 'add_text', text: 'A', startUs: 0, id: 'styled' },
    media,
    newId
  )
  const op = Schema.decodeUnknownSync(UpdateText)({
    op: 'update_text',
    textId: 'styled',
    color: '#00ff00',
    font: 'sans',
    align: 'left',
    background: true,
    shadow: true,
    stroke: { color: '#000000', width: 0.2 },
  })
  expect(handleTextMedia(withText, op, media, newId).texts[0]).toMatchObject({
    color: '#00ff00',
    font: 'sans',
    align: 'left',
    background: true,
    shadow: true,
    stroke: { color: '#000000', width: 0.2 },
  })
})

test('update_text applies stroke from the nested style object', () => {
  const withText = handleTextMedia(
    project,
    { op: 'add_text', text: 'A', startUs: 0, id: 'nested-style' },
    media,
    newId
  )
  const op = Schema.decodeUnknownSync(UpdateText)({
    op: 'update_text',
    textId: 'nested-style',
    style: { text: 'Nested', stroke: { color: '#000000', width: 0.2 } },
  })
  const updated = handleTextMedia(withText, op, media, newId).texts[0]
  expect(updated?.text).toBe('Nested')
  expect(updated?.stroke).toEqual({
    color: '#000000',
    width: 0.2,
  })
})

test('add_text and update_text color the box and take it off', () => {
  const box = { color: '#ffd60a', radius: 0.5, lines: true }
  const edit = (from: typeof project, op: unknown) =>
    handleTextMedia(
      from,
      Schema.decodeUnknownSync(Schema.Union([AddText, UpdateText]))(op),
      media,
      newId
    )
  const added = edit(project, {
    op: 'add_text',
    text: 'A',
    startUs: 0,
    id: 'boxed',
    box,
  })
  const recolored = edit(added, {
    op: 'update_text',
    textId: 'boxed',
    style: { box: { ...box, color: '#112233' } },
  })
  const plain = edit(recolored, {
    op: 'update_text',
    textId: 'boxed',
    box: null,
  })

  expect(added.texts[0]?.box).toEqual(box)
  expect(recolored.texts[0]?.box).toEqual({ ...box, color: '#112233' })
  expect(plain.texts[0]).not.toHaveProperty('box')
})

test('add_text explicit style overrides its template defaults', () => {
  const text = handleTextMedia(
    project,
    {
      op: 'add_text',
      text: 'A',
      startUs: 0,
      id: 'templated',
      template: TEXT_TEMPLATES[0]?.id,
      color: '#ff0000',
    },
    media,
    newId
  ).texts[0]
  expect(text?.color).toBe('#ff0000')
})
test('update_text changes text and position in time', () =>
  expect(
    handleTextMedia(
      handleTextMedia(
        project,
        { op: 'add_text', text: 'A', startUs: 0, id: 't' },
        media,
        newId
      ),
      { op: 'update_text', textId: 't', text: 'B', startUs: 500_000 },
      media,
      newId
    ).texts[0]
  ).toMatchObject({ text: 'B', startUs: 500_000 }))
test('style_text_range applies span styling', () => {
  const withText = handleTextMedia(
    project,
    { op: 'add_text', text: 'Hello', startUs: 0, id: 't' },
    media,
    newId
  )
  expect(
    handleTextMedia(
      withText,
      {
        op: 'style_text_range',
        textId: 't',
        start: 0,
        end: 2,
        color: '#ff0000',
      },
      media,
      newId
    ).texts[0]?.spans
  ).toEqual([{ start: 0, end: 2, color: '#ff0000' }])
})
test('set_captions adds cues', () =>
  expect(
    handleTextMedia(
      project,
      {
        op: 'set_captions',
        cues: [{ text: 'Hi', startUs: 0, endUs: 1_000_000 }],
      },
      media,
      newId
    ).texts.some((text) => text.group === 'captions')
  ).toBe(true))

test('set_captions restyles existing captions without replacing cues', () => {
  const captions = handleTextMedia(
    project,
    {
      op: 'set_captions',
      cues: [{ text: 'Hi', startUs: 0, endUs: 1_000_000 }],
    },
    media,
    newId
  )
  const restyled = handleTextMedia(
    captions,
    { op: 'set_captions', style: 'bold' },
    media,
    newId
  )
  expect(
    restyled.texts.filter((text) => text.group === 'captions')
  ).toHaveLength(1)
  expect(
    restyled.texts.find((text) => text.group === 'captions')?.size
  ).not.toBe(captions.texts.find((text) => text.group === 'captions')?.size)
})

test('add_text supports a template, placement, rotation and animation', () => {
  const added = handleTextMedia(
    project,
    {
      op: 'add_text',
      text: 'Title',
      startUs: 0,
      id: 'title',
      template: 'title',
      x: 0.4,
      y: 0.3,
      rotation: 15,
      animIn: { kind: 'fade', durationUs: 400_000 },
    },
    media,
    newId
  )
  expect(added.texts[0]).toMatchObject({
    id: 'title',
    x: 0.4,
    y: 0.3,
    rotation: 15,
    animIn: { kind: 'fade' },
  })
})

test('update_text supports placement and animation fields', () => {
  const withText = handleTextMedia(
    project,
    { op: 'add_text', text: 'A', startUs: 0, id: 't' },
    media,
    newId
  )
  const updated = handleTextMedia(
    withText,
    {
      op: 'update_text',
      textId: 't',
      x: 0.2,
      size: 0.08,
      rotation: 20,
      animOut: { kind: 'fade', durationUs: 500_000 },
    },
    media,
    newId
  )
  expect(updated.texts[0]).toMatchObject({
    x: 0.2,
    size: 0.08,
    rotation: 20,
    animOut: { kind: 'fade' },
  })
})

test('a blank addition leaves the previous text and its duration alone', () => {
  const added = handleTextMedia(
    project,
    { op: 'add_text', id: 'old', text: 'Old', startUs: 0, endUs: 3_000_000 },
    media,
    newId
  )
  expect(added.texts[0]?.endUs).toBe(3_000_000)
  expect(
    handleTextMedia(
      added,
      { op: 'add_text', text: ' ', startUs: 0, endUs: 1_000_000 },
      media,
      newId
    )
  ).toBe(added)
})

test('update_text applies flat fields over nested styles and template defaults', () => {
  const added = handleTextMedia(
    project,
    { op: 'add_text', id: 'old', text: 'Old', startUs: 0 },
    media,
    newId
  )
  const updated = handleTextMedia(
    added,
    {
      op: 'update_text',
      textId: 'old',
      template: TEXT_TEMPLATES[1].id,
      style: {
        text: 'Nested',
        color: '#ff0000',
        stroke: { color: '#000000', width: 0.2 },
      },
      text: 'Flat',
      color: '#123456',
      stroke: null,
    },
    media,
    newId
  )
  expect(updated.texts[0]).toMatchObject({
    text: 'Flat',
    color: '#123456',
    stroke: null,
  })
})
