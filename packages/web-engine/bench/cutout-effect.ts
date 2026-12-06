import { cutoutWgsl, loadMatteImage } from '../src/cutout/effect.ts'
import { FrameStream } from '../src/decode.ts'

const shader = `
${cutoutWgsl}
@group(0) @binding(0) var matte: texture_external;
@group(0) @binding(1) var linearSampler: sampler;

@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1);
}

@fragment fn fragment(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let alpha = cutoutAlpha(0.5, matte, linearSampler, position.xy / 32, 0.3);
  return vec4f(0, 0, 0, alpha);
}
`

export async function checkCutoutEffect(video: File, photo: File) {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw new Error('Expected WebGPU for cutout compositing')
  const device = await adapter.requestDevice()
  try {
    const module = device.createShaderModule({ code: shader })
    const layout = device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          externalTexture: {},
        },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      ],
    })
    const pipeline = await device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      vertex: { module, entryPoint: 'vertex' },
      fragment: {
        module,
        entryPoint: 'fragment',
        targets: [{ format: 'rgba8unorm' }],
      },
    })
    await checkMatte('video', video)
    await checkMatte('image', photo)

    async function checkMatte(kind: 'video' | 'image', file: File) {
      const ready = Promise.withResolvers<VideoFrame>()
      const stream =
        kind === 'video'
          ? new FrameStream(
              { key: file.name, media: file },
              0,
              () => {
                const frame = stream?.frameAt(0, true)
                if (frame) ready.resolve(frame)
              },
              ready.reject
            )
          : undefined
      const timeout = setTimeout(
        () => ready.reject(new Error('Matte decoder timed out')),
        5_000
      )
      const image =
        kind === 'image'
          ? await loadMatteImage(file, AbortSignal.timeout(5_000))
          : undefined
      try {
        const frame = image ?? stream?.frameAt(0, true) ?? (await ready.promise)
        const output = device.createTexture({
          size: [32, 32],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        })
        const data = device.createBuffer({
          size: 32 * 256,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        })
        const encoder = device.createCommandEncoder()
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: output.createView(),
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        })
        pass.setPipeline(pipeline)
        pass.setBindGroup(
          0,
          device.createBindGroup({
            layout,
            entries: [
              {
                binding: 0,
                resource: device.importExternalTexture({ source: frame }),
              },
              {
                binding: 1,
                resource: device.createSampler({
                  minFilter: 'linear',
                  magFilter: 'linear',
                }),
              },
            ],
          })
        )
        pass.draw(3)
        pass.end()
        encoder.copyTextureToBuffer(
          { texture: output },
          { buffer: data, bytesPerRow: 256 },
          [32, 32]
        )
        device.queue.submit([encoder.finish()])
        await data.mapAsync(GPUMapMode.READ)
        const pixels = new Uint8Array(data.getMappedRange())
        const alphas = Array.from(
          { length: 32 * 32 },
          (_, index) =>
            pixels[Math.floor(index / 32) * 256 + (index % 32) * 4 + 3]!
        )
        if (Math.min(...alphas) !== 0 || Math.max(...alphas) !== 128)
          throw new Error(`Expected alpha from 0 to 128 for the ${kind} matte`)
      } finally {
        clearTimeout(timeout)
        stream?.close()
        image?.close()
      }
    }
  } finally {
    device.destroy()
  }
}
