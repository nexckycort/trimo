import { expect, test } from 'bun:test'
import { Glob } from 'bun'

test('no MCP source file depends on a system FFmpeg', async () => {
  const files = await Array.fromAsync(
    new Glob('**/*.ts').scan(import.meta.dirname)
  )
  const offenders = await Promise.all(
    files
      .filter((file) => !file.endsWith('.test.ts'))
      .map(async (file) => ({
        file,
        text: await Bun.file(`${import.meta.dirname}/${file}`).text(),
      }))
  )
  expect(
    offenders
      .filter(({ text }) =>
        /ffmpeg|ffprobe|librsvg|TRIMO_GRAPHICS_BIN/i.test(text)
      )
      .map(({ file }) => file)
  ).toEqual([])
})
