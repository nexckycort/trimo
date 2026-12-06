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
    groups.forEach((entry) => {
      if (entry !== neutral) entry.buffer.destroy()
    })
    groups.clear()
  }
  const lutFor = (item: LayerLook | undefined) =>
    item && 'lut' in item && item.lut ? luts.get(item.lut.uri) : undefined
  const groupFor = (item: LayerLook | undefined) => {
    if (!item) return neutral.group
    const cached = groups.get(item)
    if (cached) return cached.group
    const lut = lutFor(item)
    if (lut && !lut.settled) return neutral.group
    const parameters = lookParameters(item, Boolean(lut?.view))
    const entry =
      parameters[23] === 0
        ? neutral
        : createGroup(parameters, lut?.view ?? fallback)
    groups.set(item, entry)
    return entry.group
  }
  return {
    layout,
    configure(
      timeline: Pick<EngineTimeline, 'segments'>,
      resolve: (uri: string) => KeyedMedia,
      wake?: () => void,
      signal?: AbortSignal
    ) {
      clearGroups()
      return luts.configure(
        new Map(Array.from(lutUrisOf(timeline), (uri) => [uri, resolve(uri)])),
        wake,
        signal
      )
    },
    ready: (item: LayerLook | undefined) => lutFor(item)?.settled !== false,
    bind: (pass: GPURenderPassEncoder, item: LayerLook | undefined) =>
      pass.setBindGroup(2, groupFor(item)),
    dispose() {
      clearGroups()
      luts.dispose()
      neutral.buffer.destroy()
      placeholder.destroy()
    },
  }
}
