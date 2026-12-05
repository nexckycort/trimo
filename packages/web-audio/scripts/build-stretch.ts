const source = await Bun.file(
  new URL(import.meta.resolve('signalsmith-stretch'))
).text()
const boundary = source.indexOf("\nif (typeof exports === 'object'")
if (boundary < 0 || !source.startsWith('let module = {}, exports = {};')) {
  throw new Error('Unrecognized Signalsmith Stretch factory layout')
}
await Bun.write(
  new URL('../dist/stretch-factory.mjs', import.meta.url),
  `${source.slice(0, boundary)}\nexport default async function createModule() {
  const wasm = await SignalsmithStretch()
  return {
    get heap() { return wasm.HEAP8 },
    presetDefault: wasm._presetDefault,
    inputLatency: wasm._inputLatency,
    outputLatency: wasm._outputLatency,
    setBuffers: wasm._setBuffers,
    seek: wasm._seek,
    process: wasm._process,
  }
}
`
)
