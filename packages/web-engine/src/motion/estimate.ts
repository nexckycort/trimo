export type Motion = { dx: number; dy: number; rotation: number; scale: number }

export type Estimate = Motion & { confidence: number; cut: boolean }

export type Similarity = { a: number; b: number; tx: number; ty: number }

export type MotionModule = {
  memory: WebAssembly.Memory
  motion_create: (width: number, height: number) => number
  motion_bytes: (estimator: number, size: number) => number
  motion_swap: (estimator: number) => number
  motion_plane_luma: (
    estimator: number,
    offset: number,
    stride: number,
    factor: number
  ) => void
  motion_rgba_luma: (estimator: number) => void
  motion_estimate: (estimator: number) => number
  motion_fit: (estimator: number, count: number, prior: number) => number
}

export const motionModuleUrl = new URL('./motion.wasm', import.meta.url)

export const instantiateMotionModule = async (source: BufferSource) =>
  motionModule(await WebAssembly.instantiate(await WebAssembly.compile(source)))

export const streamMotionModule = async (source: Response) =>
  motionModule((await WebAssembly.instantiateStreaming(source)).instance)

const motionModule = (instance: WebAssembly.Instance) => {
  if (!isMotionModule(instance.exports))
    throw new Error('The motion module is missing exports')
  return instance.exports
}

const isMotionModule = (
  exports: WebAssembly.Exports
): exports is MotionModule =>
  exports.memory instanceof WebAssembly.Memory &&
  [
    'motion_create',
    'motion_bytes',
    'motion_swap',
    'motion_plane_luma',
    'motion_rgba_luma',
    'motion_estimate',
    'motion_fit',
  ].every((name) => typeof exports[name] === 'function')

export const createMotionEstimator = (
  module: MotionModule,
  width: number,
  height: number
) => {
  const estimator = module.motion_create(width, height)
  let bytesLength = 0
  const bytes = (size: number) => {
    const at = module.motion_bytes(estimator, size)
    bytesLength = size
    return new Uint8Array(module.memory.buffer, at, size)
  }
  const estimate = (): Estimate => {
    const values = new Float64Array(
      module.memory.buffer,
      module.motion_estimate(estimator),
      6
    )
    return {
      dx: values[2]!,
      dy: values[3]!,
      rotation: Math.atan2(values[1]!, values[0]!),
      scale: Math.hypot(values[0]!, values[1]!),
      confidence: values[4]!,
      cut: values[5] === 1,
    }
  }
  return {
    bytes,
    nextPlane(offset: number, stride: number, factor: number) {
      if (
        !Number.isSafeInteger(offset) ||
        offset < 0 ||
        !Number.isSafeInteger(factor) ||
        factor < 1 ||
        factor > 257 ||
        !Number.isSafeInteger(stride) ||
        stride < width * factor ||
        offset + (height * factor - 1) * stride + width * factor > bytesLength
      )
        throw new RangeError('Luma plane does not fit the motion estimator')
      module.motion_swap(estimator)
      module.motion_plane_luma(estimator, offset, stride, factor)
      return estimate()
    },
    nextRgba(rgba: Uint8ClampedArray) {
      if (rgba.length !== width * height * 4)
        throw new RangeError('RGBA frame does not fit the motion estimator')
      bytes(rgba.length).set(rgba)
      module.motion_swap(estimator)
      module.motion_rgba_luma(estimator)
      return estimate()
    },
    fit(
      from: Float32Array,
      to: Float32Array,
      weights: Float32Array,
      prior: Similarity | null
    ) {
      const count = weights.length
      if (from.length !== 2 * count || to.length !== 2 * count)
        throw new RangeError('Motion fit needs two coordinates per weight')
      const priorOffset = 8 * Math.ceil((20 * count) / 8)
      const at = module.motion_bytes(estimator, priorOffset + 32)
      bytesLength = 0
      const points = new Float32Array(module.memory.buffer, at, 5 * count)
      points.set(from)
      points.set(to, 2 * count)
      points.set(weights, 4 * count)
      if (prior)
        new Float64Array(module.memory.buffer, at + priorOffset, 4).set([
          prior.a,
          prior.b,
          prior.tx,
          prior.ty,
        ])
      const values = new Float64Array(
        module.memory.buffer,
        module.motion_fit(estimator, count, prior ? at + priorOffset : 0),
        5
      )
      return {
        share: values[4]!,
        similarity: {
          a: values[0]!,
          b: values[1]!,
          tx: values[2]!,
          ty: values[3]!,
        },
      }
    },
  }
}
