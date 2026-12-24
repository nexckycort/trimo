import { expect, test } from 'bun:test'
import { Schema } from 'effect'
import { FONT_CATALOG } from '../font-catalog.ts'
import { textBlockBounds } from '../text-block-template.ts'
import { FONT_METRICS } from '../text-metrics.ts'
import { TextTemplateLayer } from '../text-template-layers.ts'
import { TEXT_TEMPLATES } from '../text-templates.ts'
import { SYSTEM_FONT } from '../text.ts'
import {
  designLayers,
  TEXT_DESIGN_CATEGORIES,
  TEXT_DESIGNS,
  textDesignSlots,
} from './index.ts'

const MAX_LAYERS = 5
const PORTRAIT_WIDTH = 9 / 16

const failing = (ok: (design: (typeof TEXT_DESIGNS)[number]) => boolean) =>
  TEXT_DESIGNS.filter((design) => !ok(design)).map((design) => design.id)

test('every category has designs and every id is unique', () => {
  expect(new Set(TEXT_DESIGNS.map((design) => design.category))).toEqual(
    new Set(TEXT_DESIGN_CATEGORIES)
  )
  expect(
    new Set([...TEXT_DESIGNS, ...TEXT_TEMPLATES].map(({ id }) => id)).size
  ).toBe(TEXT_DESIGNS.length + TEXT_TEMPLATES.length)
})

test('designs stay light: few layers and few texts', () => {
  expect(
    failing(
      (design) =>
        design.layers.length <= MAX_LAYERS &&
        textDesignSlots(design) >= 2 &&
        textDesignSlots(design) <= 3
    )
  ).toEqual([])
})

test('designs only use bundled fonts', () => {
  const bundled = new Set(FONT_CATALOG.map((font) => font.id))
  expect(
    failing((design) =>
      design.layers.every(
        (layer) => layer.kind === 'decoration' || bundled.has(layer.font)
      )
    )
  ).toEqual([])
})

test('designs are valid template layers', () => {
  const valid = Schema.is(TextTemplateLayer)
  expect(
    failing((design) =>
      designLayers(design, ['one', 'two', 'three']).every(valid)
    )
  ).toEqual([])
})

test('designs fit a portrait video', () => {
  expect(
    failing((design) => {
      const bounds = textBlockBounds(designLayers(design, ['a', 'b', 'c']))
      return bounds.right - bounds.left <= PORTRAIT_WIDTH
    })
  ).toEqual([])
})

test('every bundled font has its measures', () => {
  expect(
    FONT_CATALOG.filter(
      (font) => font.id !== SYSTEM_FONT && !FONT_METRICS[font.id]
    )
  ).toEqual([])
})
