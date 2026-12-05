import type { EngineTimeline } from '@trimo/core'

const shader = `
@group(0) @binding(0) var video: texture_external;
@group(1) @binding(0) var linearSampler: sampler;
@group(1) @binding(1) var<uniform> rotation: u32;

struct Vertex {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vertex(@builtin(vertex_index) index: u32) -> Vertex {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Vertex(vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1), uv);
}

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  let uv = input.uv;
  switch rotation {
    case 90u: { return textureSampleBaseClampToEdge(video, linearSampler, vec2f(uv.y, 1 - uv.x)); }
    case 180u: { return textureSampleBaseClampToEdge(video, linearSampler, 1 - uv); }
    case 270u: { return textureSampleBaseClampToEdge(video, linearSampler, vec2f(1 - uv.y, uv.x)); }
    default: { return textureSampleBaseClampToEdge(video, linearSampler, uv); }
  }
}
`

export const createRenderer = async (canvas: OffscreenCanvas) => {
  const adapter = await navigator.gpu?.requestAdapter()
  const context = canvas.getContext('webgpu')
  if (!adapter || !context) throw new Error('WebGPU is unavailable')
  const device = await adapter.requestDevice()
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })
  const module = device.createShaderModule({ code: shader })
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vertex' },
    fragment: { module, entryPoint: 'fragment', targets: [{ format }] },
  })
  const textureLayout = pipeline.getBindGroupLayout(0)
  const rotation = new Uint32Array(1)
  const buffer = device.createBuffer({
    size: 4,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const uniforms = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(1),
    entries: [
      {
        binding: 0,
        resource: device.createSampler({
          magFilter: 'linear',
          minFilter: 'linear',
        }),
      },
      { binding: 1, resource: { buffer } },
    ],
  })
  const color = { r: 0, g: 0, b: 0, a: 1 }
  const attachment: GPURenderPassColorAttachment = {
    view: context.getCurrentTexture().createView(),
    clearValue: color,
    loadOp: 'clear',
    storeOp: 'store',
  }
  const passDescriptor = { colorAttachments: [attachment] }
  const textureEntry: GPUBindGroupEntry = { binding: 0, resource: buffer }
  const videoGroup = { layout: textureLayout, entries: [textureEntry] }
  let external: GPUExternalTextureDescriptor | undefined
  const commands: GPUCommandBuffer[] = []
  let canvasAspect = canvas.width / canvas.height

  return {
    configure(timeline: EngineTimeline) {
      const rgb =
        timeline.background.kind === 'color'
          ? Number.parseInt(timeline.background.color.slice(1), 16)
          : 0
      color.r = (rgb >> 16) / 255
      color.g = ((rgb >> 8) & 255) / 255
      color.b = (rgb & 255) / 255
      canvasAspect = timeline.canvas.width / timeline.canvas.height
    },
    draw(frame: VideoFrame | undefined, aspect = 1, degrees = 0) {
      attachment.view = context.getCurrentTexture().createView()
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginRenderPass(passDescriptor)
      if (frame) {
        const projectWidth = Math.min(
          canvas.width,
          canvas.height * canvasAspect
        )
        const projectHeight = Math.min(
          canvas.height,
          canvas.width / canvasAspect
        )
        const width = Math.min(projectWidth, projectHeight * aspect)
        const height = Math.min(projectHeight, projectWidth / aspect)
        if (rotation[0] !== degrees) {
          rotation[0] = degrees
          device.queue.writeBuffer(buffer, 0, rotation)
        }
        external ??= { source: frame }
        external.source = frame
        textureEntry.resource = device.importExternalTexture(external)
        pass.setPipeline(pipeline)
        pass.setViewport(
          (canvas.width - width) / 2,
          (canvas.height - height) / 2,
          width,
          height,
          0,
          1
        )
        pass.setBindGroup(0, device.createBindGroup(videoGroup))
        pass.setBindGroup(1, uniforms)
        pass.draw(3)
      }
      pass.end()
      commands[0] = encoder.finish()
      device.queue.submit(commands)
      textureEntry.resource = buffer
    },
    lost: device.lost,
    dispose: () => device.destroy(),
  }
}
