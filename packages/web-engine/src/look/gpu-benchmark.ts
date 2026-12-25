import { engineMask, NEUTRAL_ADJUSTMENTS } from '@trimo/core'
import { createCompositeLook } from './composite.ts'
import { lookTimeline, SWAP_CUBE } from './gpu-fixtures.ts'
import { createLayerLook } from './layer.ts'
import type { LayerLook } from './parameters.ts'
import { layerLookShader } from './shader.ts'

const width = 1920
const height = 1080
const format = 'rgba8unorm'
const iterations = 64
const warmup = 16
const shader = `
${layerLookShader}
@group(0) @binding(0) var image: texture_2d<f32>;

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Vertex(vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1), uv);
}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let color = applyLayerLook(textureLoad(image, vec2i(input.position.xy), 0), input.uv);
  return vec4f(color.rgb, color.a * maskCoverage(input.uv, 1 / look.sizeAndShape.x));
}
`

export const benchmarkLookPasses = async () => {
  const adapter = await navigator.gpu.requestAdapter()
  if (!adapter) throw new Error('No WebGPU adapter')
  const timestamps = adapter.features.has('timestamp-query')
  const device = await adapter.requestDevice({
    requiredFeatures: timestamps ? ['timestamp-query'] : [],
  })
  try {
    return {
      adapter: {
        vendor: adapter.info.vendor,
        architecture: adapter.info.architecture,
        device: adapter.info.device,
        description: adapter.info.description,
        isFallbackAdapter: adapter.info.isFallbackAdapter,
      },
      width,
      height,
      timing: timestamps
        ? 'GPU timestamps plus queue wall time'
        : 'queue wall time',
      cases: await timePasses(device, timestamps),
    }
  } finally {
    device.destroy()
  }
}

const timePasses = async (device: GPUDevice, timestamps: boolean) => {
  const timeline = lookTimeline(width, height)
  const item = {
    ...timeline.segments[0]!,
    filter: { kind: 'vivid' as const, intensity: 0.7 },
    adjust: { ...NEUTRAL_ADJUSTMENTS, brightness: 0.2, contrast: 0.5 },
    lut: { uri: 'swap.cube', intensity: 0.75 },
  }
  const overlay: LayerLook = {
    width,
    height,
    adjust: NEUTRAL_ADJUSTMENTS,
    chroma: {
      color: '#00ff00',
      similarity: 0.35,
      smoothness: 0.08,
      spill: 0.1,
    },
    mask: engineMask(
      { shape: 'star', feather: 0.2, invert: false },
      { width, height }
    ),
  }
  const look = createLayerLook(device)
  await look.configure({ segments: [item], overlays: [] }, (uri) => ({
    key: uri,
    media: SWAP_CUBE,
  }))
  const grade = await createCompositeLook(device, format)
  grade.configure([
    { id: 'lane', kind: 'fade', intensity: 1, startUs: 0, endUs: 1 },
  ])
  const layout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} }],
  })
  const module = device.createShaderModule({ code: shader })
  const pipeline = await device.createRenderPipelineAsync({
    layout: device.createPipelineLayout({
      bindGroupLayouts: [
        layout,
        device.createBindGroupLayout({ entries: [] }),
        look.layout,
      ],
    }),
    vertex: { module },
    fragment: {
      module,
      targets: [
        {
          format,
          blend: {
            color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
          },
        },
      ],
    },
  })
  const input = device.createTexture({
    size: [width, height],
    format,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  const pixels = new Uint8Array(width * height * 4)
  for (let pixel = 0; pixel < width * height; pixel++) {
    pixels.set(
      pixel % width < width / 2 ? [64, 192, 80, 255] : [224, 64, 128, 255],
      pixel * 4
    )
  }
  device.queue.writeTexture(
    { texture: input },
    pixels,
    { bytesPerRow: width * 4, rowsPerImage: height },
    [width, height]
  )
  const source = device.createBindGroup({
    layout,
    entries: [{ binding: 0, resource: input.createView() }],
  })
  const output = device.createTexture({
    size: [width, height],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  })
  const view = output.createView()
  const querySet = timestamps
    ? device.createQuerySet({ type: 'timestamp', count: 2 })
    : undefined
  const queryBuffer = timestamps
    ? device.createBuffer({
        size: 16,
        usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
      })
    : undefined
  const results = timestamps
    ? device.createBuffer({
        size: iterations * 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
      })
    : undefined
  const composition: GPURenderPassDescriptor = {
    colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }],
  }
  const run = async (
    layers: readonly (LayerLook | undefined)[],
    lane: boolean
  ) => {
    layers.forEach((layer) => {
      if (layer) look.prepare(layer)
    })
    grade.select(lane ? 0 : 1)
    composition.colorAttachments = [
      {
        view: grade.targetView(grade.target(output)),
        loadOp: 'clear',
        storeOp: 'store',
      },
    ]
    const submit = (count: number, query: boolean) => {
      for (let frame = 0; frame < count; frame++) {
        const commands = device.createCommandEncoder()
        if (query && querySet && !lane) {
          composition.timestampWrites = {
            querySet,
            beginningOfPassWriteIndex: 0,
            endOfPassWriteIndex: 1,
          }
        }
        const pass = commands.beginRenderPass(composition)
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, source)
        for (const layer of layers) {
          look.bind(pass, layer)
          pass.draw(3)
        }
        pass.end()
        if (lane) grade.beginOutput(commands, output).end()
        if (query && querySet && queryBuffer && results && !lane) {
          commands.resolveQuerySet(querySet, 0, 2, queryBuffer, 0)
          commands.copyBufferToBuffer(queryBuffer, 0, results, frame * 16, 16)
        }
        device.queue.submit([commands.finish()])
      }
    }
    submit(warmup, false)
    await device.queue.onSubmittedWorkDone()
    const started = performance.now()
    submit(iterations, true)
    await device.queue.onSubmittedWorkDone()
    const wallMs = (performance.now() - started) / iterations
    delete composition.timestampWrites
    if (!results || lane) return { wallMs }
    await results.mapAsync(GPUMapMode.READ)
    const times = new BigUint64Array(results.getMappedRange())
    const gpuMs = Array.from(
      { length: iterations },
      (_, i) => Number(times[i * 2 + 1]! - times[i * 2]!) / 1e6
    ).sort((a, b) => a - b)
    results.unmap()
    return {
      wallMs,
      p50GpuMs: gpuMs[iterations / 2],
      p95GpuMs: gpuMs[Math.ceil(iterations * 0.95) - 1],
    }
  }

  const cases = [
    { name: 'neutral', timing: await run([undefined], false) },
    {
      name: 'preset',
      timing: await run(
        [{ ...item, lut: null, adjust: NEUTRAL_ADJUSTMENTS }],
        false
      ),
    },
    {
      name: 'preset-and-two-adjustments',
      timing: await run([{ ...item, lut: null }], false),
    },
    {
      name: 'preset-lut-and-two-adjustments',
      timing: await run([item], false),
    },
    { name: 'chroma-and-mask', timing: await run([overlay], false) },
    {
      name: 'graded-clip-and-overlay',
      timing: await run([item, overlay], false),
    },
    {
      name: 'graded-clip-overlay-and-filter-lane',
      timing: await run([item, overlay], true),
    },
  ]
  look.dispose()
  grade.dispose()
  return cases
}
