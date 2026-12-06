const shader = `
struct Quad {
  center: vec2f,
  half: vec2f,
  turn: vec2f,
  frame: vec2f,
  reveal: vec4f,
  opacity: f32,
}

@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var<uniform> quad: Quad;

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
  let uv = vec2f(f32(index & 1u), f32(index >> 1u));
  let local = (uv * 2 - 1) * quad.half;
  let turned = vec2f(
    quad.turn.x * local.x - quad.turn.y * local.y,
    quad.turn.y * local.x + quad.turn.x * local.y
  );
  let at = (quad.center + turned) / quad.frame;
  return Vertex(vec4f(at.x * 2 - 1, 1 - at.y * 2, 0, 1), uv);
}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let color = textureSample(source, linearSampler, input.uv);
  let shown = input.uv.y < quad.reveal.x ||
    (input.uv.y < quad.reveal.y && input.uv.x < quad.reveal.z);
  return select(vec4f(0), color * quad.opacity, shown);
}
`

const STRIDE = 256
const FLOATS = STRIDE / 4
const QUAD_BYTES = 64

export type TextTexture = {
  texture: GPUTexture
  width: number
  height: number
  frameHeight: number
}

export type TextQuad = {
  texture: TextTexture
  centerX: number
  centerY: number
  scale: number
  rotation: number
  opacity: number
  revealTop: number
  revealBottom: number
  revealRight: number
}

export type FrameRect = { x: number; y: number; width: number; height: number }

export type TextPass = ReturnType<typeof createTextPass>

export const createTextPass = (device: GPUDevice, format: GPUTextureFormat) => {
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
      {
        binding: 2,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { hasDynamicOffset: true, minBindingSize: QUAD_BYTES },
      },
    ],
  })
  const module = device.createShaderModule({ code: shader })
  const blend: GPUBlendComponent = {
    srcFactor: 'one',
    dstFactor: 'one-minus-src-alpha',
  }
  const pipeline = device.createRenderPipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'vertex' },
    fragment: {
      module,
      entryPoint: 'fragment',
      targets: [{ format, blend: { color: blend, alpha: blend } }],
    },
    primitive: { topology: 'triangle-strip' },
  })
  const sampler = device.createSampler({
    magFilter: 'linear',
    minFilter: 'linear',
  })
  let capacity = 0
  let generation = 0
  let buffer: GPUBuffer | undefined
  let data = new Float32Array(0)
  const offsets = new Uint32Array(1)

  const reserve = (count: number) => {
    if (count <= capacity) return
    capacity = Math.max(8, count * 2)
    buffer?.destroy()
    buffer = device.createBuffer({
      size: capacity * STRIDE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    data = new Float32Array(capacity * FLOATS)
    generation++
  }
  const groups = new WeakMap<
    TextTexture,
    { group: GPUBindGroup; generation: number }
  >()

  const groupOf = (texture: TextTexture) => {
    const cached = groups.get(texture)
    if (cached?.generation === generation) return cached.group
    const group = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: texture.texture.createView() },
        { binding: 1, resource: sampler },
        { binding: 2, resource: { buffer: buffer!, size: QUAD_BYTES } },
      ],
    })
    groups.set(texture, { group, generation })
    return group
  }

  return {
    upload(source: OffscreenCanvas, frameHeight: number): TextTexture {
      const size = [source.width, source.height]
      const texture = device.createTexture({
        size,
        format: 'rgba8unorm',
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.RENDER_ATTACHMENT,
      })
      device.queue.copyExternalImageToTexture(
        { source },
        { texture, premultipliedAlpha: true },
        size
      )
      return {
        texture,
        width: source.width,
        height: source.height,
        frameHeight,
      }
    },
    encode(
      pass: GPURenderPassEncoder,
      frame: FrameRect,
      quads: readonly TextQuad[],
      count: number
    ) {
      if (count === 0) return
      reserve(count)
      for (let index = 0; index < count; index++) {
        const quad = quads[index]!
        const base = index * FLOATS
        const radians = (quad.rotation * Math.PI) / 180
        const scale = (quad.scale * frame.height) / quad.texture.frameHeight
        data[base] = quad.centerX * frame.width
        data[base + 1] = quad.centerY * frame.height
        data[base + 2] = (quad.texture.width / 2) * scale
        data[base + 3] = (quad.texture.height / 2) * scale
        data[base + 4] = Math.cos(radians)
        data[base + 5] = Math.sin(radians)
        data[base + 6] = frame.width
        data[base + 7] = frame.height
        data[base + 8] = quad.revealTop
        data[base + 9] = quad.revealBottom
        data[base + 10] = quad.revealRight
        data[base + 12] = quad.opacity
      }
      device.queue.writeBuffer(buffer!, 0, data, 0, count * FLOATS)
      pass.setViewport(frame.x, frame.y, frame.width, frame.height, 0, 1)
      pass.setPipeline(pipeline)
      for (let index = 0; index < count; index++) {
        offsets[0] = index * STRIDE
        pass.setBindGroup(0, groupOf(quads[index]!.texture), offsets, 0, 1)
        pass.draw(4)
      }
    },
    dispose() {
      buffer?.destroy()
    },
  }
}
