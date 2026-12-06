import type { EngineTimeline } from '@trimo/core'
import { createCompositeLook } from './look/composite.ts'
import { createLayerLook } from './look/layer.ts'
import type { LayerLook } from './look/parameters.ts'
import { layerLookShader } from './look/shader.ts'
import type { KeyedMedia } from './protocol.ts'

const vertex = `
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

fn rotate(uv: vec2f) -> vec2f {
  switch rotation {
    case 90u: { return vec2f(uv.y, 1 - uv.x); }
    case 180u: { return 1 - uv; }
    case 270u: { return vec2f(1 - uv.y, uv.x); }
    default: { return uv; }
  }
}
`

const videoShader = `${vertex}
${layerLookShader}
@group(0) @binding(0) var source: texture_external;

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  return applyLayerLook(textureSampleBaseClampToEdge(source, linearSampler, rotate(input.uv)), input.uv);
}
`

const imageShader = `${vertex}
${layerLookShader}
@group(0) @binding(0) var source: texture_2d<f32>;

@fragment fn fragment(input: Vertex) -> @location(0) vec4f {
  return applyLayerLook(textureSample(source, linearSampler, rotate(input.uv)), input.uv);
}
`

export type VideoLayer = {
  kind: 'video'
  frame: VideoFrame | undefined
  aspect: number
  rotation: number
}

export type ImageLayer = {
  kind: 'image'
  texture: GPUTexture
  group: GPUBindGroup
  aspect: number
  bytes: number
}

export type Layer = VideoLayer | ImageLayer
export type Renderer = Awaited<ReturnType<typeof createRenderer>>

export const createRenderer = async (canvas: OffscreenCanvas) => {
  const adapter = await navigator.gpu?.requestAdapter()
  const context = canvas.getContext('webgpu')
  if (!adapter || !context) throw new Error('WebGPU is unavailable')
  const device = await adapter.requestDevice()
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({ device, format, alphaMode: 'opaque' })
  const fragment = GPUShaderStage.FRAGMENT
  const uniformLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: fragment, sampler: {} },
      { binding: 1, visibility: fragment, buffer: {} },
    ],
  })
  const videoLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: fragment, externalTexture: {} }],
  })
  const imageLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: fragment, texture: {} }],
  })
  const look = createLayerLook(device)
  const pipeline = (layout: GPUBindGroupLayout, code: string) => {
    const module = device.createShaderModule({ code })
    return device.createRenderPipelineAsync({
      layout: device.createPipelineLayout({
        bindGroupLayouts: [layout, uniformLayout, look.layout],
      }),
      vertex: { module, entryPoint: 'vertex' },
      fragment: {
        module,
        entryPoint: 'fragment',
        targets: [
          {
            format,
            blend: {
              color: {
                srcFactor: 'src-alpha',
                dstFactor: 'one-minus-src-alpha',
              },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
            },
          },
        ],
      },
    })
  }
  const [videoPipeline, imagePipeline, compositeLook] = await Promise.all([
    pipeline(videoLayout, videoShader),
    pipeline(imageLayout, imageShader),
    createCompositeLook(device, format),
  ]).catch((error: unknown) => {
    device.destroy()
    throw error
  })
  const rotation = new Uint32Array(1)
  const buffer = device.createBuffer({
    size: 4,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const uniforms = device.createBindGroup({
    layout: uniformLayout,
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
  const videoEntry: GPUBindGroupEntry = { binding: 0, resource: buffer }
  const videoGroup = { layout: videoLayout, entries: [videoEntry] }
  let external: GPUExternalTextureDescriptor | undefined
  const commands: GPUCommandBuffer[] = []
  let projectAspect = canvas.width / canvas.height

  const encodeLayer = (
    pass: GPURenderPassEncoder,
    layer: Layer,
    item: LayerLook | undefined
  ) => {
    const projectWidth = Math.min(canvas.width, canvas.height * projectAspect)
    const projectHeight = Math.min(canvas.height, canvas.width / projectAspect)
    const width = Math.min(projectWidth, projectHeight * layer.aspect)
    const height = Math.min(projectHeight, projectWidth / layer.aspect)
    const degrees = layer.kind === 'video' ? layer.rotation : 0
    if (rotation[0] !== degrees) {
      rotation[0] = degrees
      device.queue.writeBuffer(buffer, 0, rotation)
    }
    if (layer.kind === 'video' && layer.frame) {
      external ??= { source: layer.frame }
      external.source = layer.frame
      videoEntry.resource = device.importExternalTexture(external)
      pass.setPipeline(videoPipeline)
      pass.setBindGroup(0, device.createBindGroup(videoGroup))
      videoEntry.resource = buffer
    }
    if (layer.kind === 'image') {
      pass.setPipeline(imagePipeline)
      pass.setBindGroup(0, layer.group)
    }
    pass.setBindGroup(1, uniforms)
    look.bind(pass, item)
    pass.setViewport(
      (canvas.width - width) / 2,
      (canvas.height - height) / 2,
      width,
      height,
      0,
      1
    )
    pass.draw(3)
  }

  return {
    configure(
      timeline: Pick<
        EngineTimeline,
        'background' | 'canvas' | 'segments' | 'filters'
      >,
      resolve: (uri: string) => KeyedMedia,
      wake?: () => void,
      signal?: AbortSignal
    ) {
      const rgb =
        timeline.background.kind === 'color'
          ? Number.parseInt(timeline.background.color.slice(1), 16)
          : 0
      color.r = (rgb >> 16) / 255
      color.g = ((rgb >> 8) & 255) / 255
      color.b = (rgb & 255) / 255
      projectAspect = timeline.canvas.width / timeline.canvas.height
      compositeLook.configure(timeline.filters)
      return look.configure(timeline, resolve, wake, signal)
    },
    prepareLook: look.prepare,
    selectFilters: (timeUs: number) => compositeLook.select(timeUs),
    draw(layer: Layer | undefined, item?: LayerLook, timeUs = 0) {
      compositeLook.select(timeUs)
      const output = context.getCurrentTexture()
      const view = output.createView()
      attachment.view = compositeLook.target(output, view)
      const encoder = device.createCommandEncoder()
      const pass = encoder.beginRenderPass(passDescriptor)
      if (layer && (layer.kind === 'image' || layer.frame))
        encodeLayer(pass, layer, item)
      pass.end()
      compositeLook.apply(encoder, view)
      commands[0] = encoder.finish()
      device.queue.submit(commands)
    },
    upload(bitmap: ImageBitmap): ImageLayer {
      const size = [bitmap.width, bitmap.height]
      const texture = device.createTexture({
        size,
        format: 'rgba8unorm',
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.RENDER_ATTACHMENT,
      })
      try {
        device.queue.copyExternalImageToTexture(
          { source: bitmap },
          { texture },
          size
        )
        return {
          kind: 'image',
          texture,
          group: device.createBindGroup({
            layout: imageLayout,
            entries: [{ binding: 0, resource: texture.createView() }],
          }),
          aspect: bitmap.width / bitmap.height,
          bytes: bitmap.width * bitmap.height * 4,
        }
      } catch (error) {
        texture.destroy()
        throw error
      }
    },
    lost: device.lost,
    dispose() {
      look.dispose()
      compositeLook.dispose()
      device.destroy()
    },
  }
}
