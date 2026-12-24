const shader = `
struct Quad {
  center: vec2f,
  half: vec2f,
  turn: vec2f,
  frame: vec2f,
  reveal: vec4f,
  cursor: vec4f,
  cursorColor: vec4f,
  opacity: f32,
  nextOpacity: f32,
  glow: f32,
  waveHeight: f32,
  wavePhase: f32,
  waveTurns: f32,
}

@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var linearSampler: sampler;
@group(0) @binding(2) var<uniform> quad: Quad;
@group(0) @binding(3) var halo: texture_2d<f32>;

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
  let sway = quad.waveHeight * sin(quad.wavePhase - quad.waveTurns * input.uv.x);
  let uv = vec2f(input.uv.x, input.uv.y - sway);
  let base = textureSample(source, linearSampler, uv);
  let light = textureSample(halo, linearSampler, uv) * quad.glow;
  let inLine = uv.y >= quad.reveal.x && uv.y < quad.reveal.y;
  var shown = 0.0;
  if (uv.y < quad.reveal.x || (inLine && uv.x < quad.reveal.z)) {
    shown = 1.0;
  } else if (inLine && uv.x < quad.reveal.w) {
    shown = quad.nextOpacity;
  }
  var color = (base + light - base * light) * shown;
  if (all(uv >= quad.cursor.xy) && all(uv < quad.cursor.zw)) {
    color = quad.cursorColor;
  }
  return color * quad.opacity;
}
`

const STRIDE = 256
const FLOATS = STRIDE / 4
const QUAD_BYTES = 112

export type TextTexture = {
  texture: GPUTexture
  width: number
  height: number
  frameHeight: number
  halo?: GPUTexture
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
  revealNext: number
  nextOpacity: number
  glow: number
  waveHeight: number
  wavePhase: number
  waveTurns: number
  cursorLeft: number
  cursorTop: number
  cursorRight: number
  cursorBottom: number
  color: readonly [number, number, number]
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
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: {} },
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
  const dark = device.createTexture({
    size: [1, 1],
    format: 'rgba8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING,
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
        { binding: 3, resource: (texture.halo ?? dark).createView() },
      ],
    })
    groups.set(texture, { group, generation })
    return group
  }

  return {
    upload(source: OffscreenCanvas) {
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
      return texture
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
        data[base + 11] = quad.revealNext
        data[base + 12] = quad.cursorLeft
        data[base + 13] = quad.cursorTop
        data[base + 14] = quad.cursorRight
        data[base + 15] = quad.cursorBottom
        data[base + 16] = quad.color[0]
        data[base + 17] = quad.color[1]
        data[base + 18] = quad.color[2]
        data[base + 19] = 1
        data[base + 20] = quad.opacity
        data[base + 21] = quad.nextOpacity
        data[base + 22] = quad.glow
        data[base + 23] = quad.waveHeight
        data[base + 24] = quad.wavePhase
        data[base + 25] = quad.waveTurns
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
      dark.destroy()
    },
  }
}
