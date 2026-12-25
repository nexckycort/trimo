import { expect, test } from 'bun:test'
import {
  DECORATION_FONT_FILE,
  decorationFont,
} from './decoration-font.test-support.ts'

test('the bundled decoration font is the one the outlines build', async () => {
  expect(await Bun.file(DECORATION_FONT_FILE).bytes()).toEqual(decorationFont())
})
