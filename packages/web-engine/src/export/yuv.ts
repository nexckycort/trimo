const ROW_ALIGNMENT = 256
const SLOTS = 3

const shader = `
@group(0) @binding(0) var source: texture_2d<f32>;

const toLuma = vec3f(0.2126, 0.7152, 0.0722);

@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(uv * 2 - 1, 0, 1);
}

@fragment fn luma(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let color = textureLoad(source, vec2u(position.xy), 0).rgb;
  return vec4f((16 + 219 * dot(color, toLuma)) / 255, 0, 0, 1);
}

struct Chroma {
  @location(0) u: vec4f,
  @location(1) v: vec4f,
}

@fragment fn chroma(@builtin(position) position: vec4f) -> Chroma {
  let at = vec2u(position.xy) * 2;
  let color = 0.25 * (
    textureLoad(source, at, 0).rgb +
    textureLoad(source, at + vec2u(1, 0), 0).rgb +
    textureLoad(source, at + vec2u(0, 1), 0).rgb +
    textureLoad(source, at + vec2u(1, 1), 0).rgb
  );
  let y = dot(color, toLuma);
  return Chroma(
    vec4f((128 + 224 * (color.b - y) / 1.8556) / 255, 0, 0, 1),
    vec4f((128 + 224 * (color.r - y) / 1.5748) / 255, 0, 0, 1),
  );
}
`

const attachment = (texture: GPUTexture): GPURenderPassColorAttachment => ({
  view: texture.createView(),
  loadOp: 'clear',
  storeOp: 'store',
})

const align = (bytes: number) =>
  Math.ceil(bytes / ROW_ALIGNMENT) * ROW_ALIGNMENT

export type YuvFrames = ReturnType<typeof createYuvFrames>

export const createYuvFrames = (
  device: GPUDevice,
  format: GPUTextureFormat,
  width: number,
  height: number
) => {
  const half = { width: width / 2, height: height / 2 }
  const lumaStride = align(width)
  const chromaStride = align(half.width)
  const chromaOffset = lumaStride * height
  const chromaBytes = chromaStride * half.height
  const byteLength = chromaOffset + 2 * chromaBytes
  const plane = (size: { width: number; height: number }) =>
    device.createTexture({
      size: [size.width, size.height],
      format: 'r8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    })
  const target = device.createTexture({
    size: [width, height],
    format,
    usage:
      GPUTextureUsage.RENDER_ATTACHMENT |
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_SRC,
  })
  const planes = [plane({ width, height }), plane(half), plane(half)] as const
  const module = device.createShaderModule({ code: shader })
  const pipeline = (entryPoint: string, targets: number) =>
    device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vertex' },
      fragment: {
        module,
        entryPoint,
        targets: Array.from({ length: targets }, () => ({
          format: 'r8unorm' as const,
        })),
      },
    })
  const lumaPipeline = pipeline('luma', 1)
  const chromaPipeline = pipeline('chroma', 2)
  const group = (layout: GPUBindGroupLayout) =>
    device.createBindGroup({
      layout,
      entries: [{ binding: 0, resource: target.createView() }],
    })
  const lumaGroup = group(lumaPipeline.getBindGroupLayout(0))
  const chromaGroup = group(chromaPipeline.getBindGroupLayout(0))
  const lumaPass = { colorAttachments: [attachment(planes[0])] }
  const chromaPass = {
    colorAttachments: [attachment(planes[1]), attachment(planes[2])],
  }
  const copies = [
    {
      texture: planes[0],
      offset: 0,
      stride: lumaStride,
      size: [width, height],
    },
    {
      texture: planes[1],
      offset: chromaOffset,
      stride: chromaStride,
      size: [half.width, half.height],
    },
    {
      texture: planes[2],
      offset: chromaOffset + chromaBytes,
      stride: chromaStride,
      size: [half.width, half.height],
    },
  ]
  const layout = copies.map((copy) => ({
    offset: copy.offset,
    stride: copy.stride,
  }))
  const slots = Array.from({ length: SLOTS }, () => ({
    buffer: device.createBuffer({
      size: byteLength,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    }),
    mapped: Promise.resolve(),
  }))
  const commands: GPUCommandBuffer[] = []
  let next = 0

  return {
    target,
    ready: () => slots[next]!.mapped,
    capture(timing: { timestamp: number; duration: number }) {
      const slot = slots[next]!
      next = (next + 1) % SLOTS
      const encoder = device.createCommandEncoder()
      let pass = encoder.beginRenderPass(lumaPass)
      pass.setPipeline(lumaPipeline)
      pass.setBindGroup(0, lumaGroup)
      pass.draw(3)
      pass.end()
      pass = encoder.beginRenderPass(chromaPass)
      pass.setPipeline(chromaPipeline)
      pass.setBindGroup(0, chromaGroup)
      pass.draw(3)
      pass.end()
      for (const copy of copies)
        encoder.copyTextureToBuffer(
          { texture: copy.texture },
          {
            buffer: slot.buffer,
            offset: copy.offset,
            bytesPerRow: copy.stride,
          },
          copy.size
        )
      commands[0] = encoder.finish()
      device.queue.submit(commands)
      commands.length = 0
      const frame = slot.buffer.mapAsync(GPUMapMode.READ).then(() => {
        try {
          return new VideoFrame(slot.buffer.getMappedRange(), {
            format: 'I420',
            codedWidth: width,
            codedHeight: height,
            layout,
            colorSpace: {
              primaries: 'bt709',
              transfer: 'iec61966-2-1',
              matrix: 'bt709',
              fullRange: false,
            },
            ...timing,
          })
        } finally {
          slot.buffer.unmap()
        }
      })
      slot.mapped = frame.then(
        () => undefined,
        () => undefined
      )
      return frame
    },
    dispose() {
      target.destroy()
      planes.forEach((texture) => texture.destroy())
      slots.forEach((slot) => slot.buffer.destroy())
    },
  }
}
