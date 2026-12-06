import type { EngineTimeline } from '@trimo/core'
import type { KeyedMedia } from '../protocol.ts'
import { createLutCache, uploadCube } from './luts.ts'
import { LOOK_BYTES, type LayerLook, lookParameters } from './parameters.ts'
import { lutUrisOf } from './sources.ts'

export const createLayerLook = (device: GPUDevice) => {
  const visibility = GPUShaderStage.FRAGMENT
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility, buffer: {} },
      { binding: 1, visibility, texture: { viewDimension: '3d' } },
      { binding: 2, visibility, sampler: {} },
    ],
  })
  const sampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
  })
  const placeholder = uploadCube(device, {
    size: 2,
    title: null,
    values: new Float32Array(24),
  })
  const fallback = placeholder.createView()
  const luts = createLutCache(device)
  const createGroup = (parameters: Float32Array, view: GPUTextureView) => {
    const buffer = device.createBuffer({
      size: LOOK_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    device.queue.writeBuffer(buffer, 0, parameters)
    const group = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: view },
        { binding: 2, resource: sampler },
      ],
    })
    return { buffer, group }
  }
  const neutral = createGroup(lookParameters(undefined, false), fallback)
  const groups = new Map<LayerLook, ReturnType<typeof createGroup>>()
  const clearGroups = () => {
    groups.forEach((entry) => entry.buffer.destroy())
    groups.clear()
  }
  const prepare = (item: LayerLook) => {
    const lut =
      'lut' in item && item.lut ? luts.get(item.lut.uri)?.view : undefined
    const parameters = lookParameters(item, Boolean(lut))
    groups.get(item)?.buffer.destroy()
    if (parameters[23] === 0) {
      groups.delete(item)
      return
    }
    groups.set(item, createGroup(parameters, lut ?? fallback))
  }
  return {
    layout,
    prepare,
    configure(
      timeline: Pick<EngineTimeline, 'segments' | 'overlays'>,
      resolve: (uri: string) => KeyedMedia,
      wake?: () => void,
      signal?: AbortSignal
    ) {
      clearGroups()
      const ready = luts.configure(
        new Map(Array.from(lutUrisOf(timeline), (uri) => [uri, resolve(uri)])),
        (uri) => {
          if (!luts.get(uri)?.view) return
          timeline.segments.forEach((item) => {
            if (item.lut?.uri === uri && item.lut.intensity > 0) prepare(item)
          })
          wake?.()
        },
        signal
      )
      timeline.segments.forEach(prepare)
      timeline.overlays.forEach(prepare)
      return ready
    },
    bind: (pass: GPURenderPassEncoder, item: LayerLook | undefined) =>
      pass.setBindGroup(2, (item && groups.get(item)?.group) || neutral.group),
    dispose() {
      clearGroups()
      luts.dispose()
      neutral.buffer.destroy()
      placeholder.destroy()
    },
  }
}
