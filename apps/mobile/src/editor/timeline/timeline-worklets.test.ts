import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'

type SerializedWorklet = {
  __closure?: readonly unknown[]
  __initData: { code: string }
}

const isWorklet = (value: unknown): value is SerializedWorklet =>
  typeof value === 'function' && '__initData' in value

const loadOnUi = (
  worklet: SerializedWorklet
): ((...args: unknown[]) => unknown) => {
  const { __closure: captures, __initData: init } = worklet
  const closure = (captures ?? []).map((value) => {
    if (isWorklet(value)) return loadOnUi(value)
    expect(value).not.toBeUndefined()
    if (typeof value === 'function')
      throw new Error('Uncompiled capture: ' + value.name)
    return value
  })
  const run: (...args: unknown[]) => unknown = runInNewContext(`(${init.code})`)
  return run.bind({ __closure: closure })
}

const compileModule = (module: string): Record<string, unknown> => {
  const plugin = import.meta.resolve('react-native-worklets/plugin')
  const require = createRequire(plugin)
  const filename = fileURLToPath(new URL(`./${module}.ts`, import.meta.url))
  const source = readFileSync(filename, 'utf8')
  const compiled = require('@babel/core').transformSync(source, {
    filename,
    babelrc: false,
    configFile: false,
    plugins: [
      require('@babel/plugin-transform-typescript'),
      require('@babel/plugin-transform-modules-commonjs'),
      require(fileURLToPath(plugin)),
    ],
  })
  const exports: Record<string, unknown> = {}
  runInNewContext(`globalThis.global = globalThis\n${compiled.code}`, {
    exports,
    require: (id: string) =>
      id === './geometry'
        ? compileModule('geometry')
        : createRequire(filename)(id),
  })
  return exports
}

const compileWorklets = async (
  module: string,
  jsOnly: readonly string[] = []
) => {
  const exports = compileModule(module)
  const functions = Object.entries(exports).filter(
    ([name, value]) => typeof value === 'function' && !jsOnly.includes(name)
  )
  expect(functions.length).toBeGreaterThan(0)
  return Object.fromEntries(
    functions.map(([name, value]) => {
      if (!isWorklet(value)) throw new Error(`${name} lacks a worklet capture`)
      return [name, loadOnUi(value)]
    })
  )
}

test('timeline geometry helpers load with only their serialized UI captures', async () => {
  const worklets = await compileWorklets('geometry')
  expect(
    worklets.spanEndUs?.(
      { id: 'audio', startUs: 100, inUs: 0, outUs: 900, track: 0 },
      {
        id: 'audio',
        mode: 'move',
        deltaUs: 40,
        baseStartUs: 100,
        baseInUs: 0,
        baseOutUs: 900,
        baseTrack: 0,
        track: 0,
      }
    )
  ).toBe(1_040)
  expect(worklets.edgeScrollPx?.(0, 320, 100)).toBeCloseTo(-28.8)
})

test('the ruler, keyframes, lane rows and text animation load from their UI captures', async () => {
  const [ruler, keyframes, lanes, animation] = await Promise.all([
    compileWorklets('ruler'),
    compileWorklets('keyframes'),
    compileWorklets('lane-rows', ['timelineLayout']),
    compileWorklets('text-animation'),
  ])
  expect(ruler.rulerLabel?.(3, 500_000, 30)).toBe('15f')
  expect(
    keyframes.keyframeSpan?.(
      [
        { offsetUs: 0, easing: 'easeIn' },
        { offsetUs: 100, easing: 'linear' },
      ],
      50
    )
  ).toMatchObject({ t: 0.125 })
  expect(lanes.rowAt?.(167, 100, 30)).toBe(2)
  expect(
    animation.animationInUs?.({
      startUs: 0,
      endUs: 100,
      animIn: { kind: 'fade', durationUs: 120 },
      animOut: { kind: 'fade', durationUs: 80 },
    })
  ).toBe(60)
})

test('thumbnail worklets preserve fractional overlap in both playback directions', async () => {
  const worklets = await compileWorklets('../timing/timing-geometry')
  const clip = { inUs: 300_000, outUs: 1_000_000, speed: 1.1, reversed: null }
  expect(worklets.clipSourceUs?.(clip, 53)).toBeCloseTo(300_058.3)
  expect(worklets.clipSourceUs?.({ ...clip, reversed: {} }, 53)).toBeCloseTo(
    999_941.7
  )
})
