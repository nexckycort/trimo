import { createFilterLane } from './filter-lane.ts'

const shader = `
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var<uniform> grade: mat4x4f;

@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(uv * vec2f(2, -2) + vec2f(-1, 1), 0, 1);
}

@fragment fn fragment(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let color = textureLoad(image, vec2i(position.xy), 0);
  return vec4f((grade * vec4f(color.rgb, 1)).rgb, color.a);
}
`

export const createCompositeLook = async (
  device: GPUDevice,
  format: GPUTextureFormat
) => {
  const module = device.createShaderModule({ code: shader })
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module },
    fragment: { module, targets: [{ format }] },
  })
  const buffer = device.createBuffer({
    size: 64,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const layout = pipeline.getBindGroupLayout(0)
  const lane = createFilterLane()
  let texture: GPUTexture | undefined
  let view: GPUTextureView | undefined
  let group: GPUBindGroup | undefined
  const releaseTarget = () => {
    texture?.destroy()
    texture = undefined
    view = undefined
    group = undefined
  }
  const target = (output: GPUTexture) => {
    if (!lane.active) return output
    const width = output.width
    const height = output.height
    if (texture?.width === width && texture.height === height) return texture
    texture?.destroy()
    texture = device.createTexture({
      size: [width, height],
      format,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC,
    })
    view = texture.createView()
    group = device.createBindGroup({
      layout,
      entries: [
        { binding: 0, resource: view },
        { binding: 1, resource: { buffer } },
      ],
    })
    return texture
  }
  const attachment: GPURenderPassColorAttachment = {
    view: undefined!,
    loadOp: 'clear',
    storeOp: 'store',
  }
  const descriptor = { colorAttachments: [attachment] }
  let revision = 0
  return {
    configure(filters: Parameters<typeof lane.configure>[0]) {
      if (!lane.configure(filters)) releaseTarget()
    },
    select(this: void, timeUs: number) {
      if (lane.select(timeUs)) {
        revision++
        if (lane.active) device.queue.writeBuffer(buffer, 0, lane.matrix)
      }
      return revision
    },
    target,
    targetView: (surface: GPUTexture) =>
      surface === texture ? view! : surface.createView(),
    apply(encoder: GPUCommandEncoder, output: GPUTexture) {
      if (!lane.active) return
      attachment.view = output.createView()
      const pass = encoder.beginRenderPass(descriptor)
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.draw(3)
      pass.end()
      attachment.view = undefined!
    },
    dispose() {
      releaseTarget()
      buffer.destroy()
    },
  }
}
