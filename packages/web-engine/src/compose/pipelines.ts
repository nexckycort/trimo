import type { EffectKind } from '@trimo/core'
import { effectShader } from './effect.ts'
import {
  blurShader,
  downsampleShader,
  framingShader,
  fullscreen,
  overlayShader,
  type SourceKind,
  transitionShader,
} from './shaders.ts'

const premultiplied: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
  alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
}

const bySource = (make: (kind: SourceKind) => Promise<GPURenderPipeline>) =>
  Promise.all([make('video'), make('image')]).then(([video, image]) => ({
    video,
    image,
  }))

export type Pipelines = Awaited<ReturnType<typeof createPipelines>>

export const createPipelines = async (
  device: GPUDevice,
  format: GPUTextureFormat,
  look: GPUBindGroupLayout
) => {
  const fragment = GPUShaderStage.FRAGMENT
  const sampler = { visibility: fragment, sampler: {} }
  const uniform = {
    visibility: GPUShaderStage.VERTEX | fragment,
    buffer: {},
  }
  const texture = { visibility: fragment, texture: {} }
  const layout = (entries: Omit<GPUBindGroupLayoutEntry, 'binding'>[]) =>
    device.createBindGroupLayout({
      entries: entries.map((entry, binding) => ({ ...entry, binding })),
    })
  const layouts = {
    video: layout([{ visibility: fragment, externalTexture: {} }]),
    image: layout([texture]),
    pass: layout([sampler, uniform]),
    textured: layout([sampler, uniform, texture]),
    transition: layout([sampler, uniform, texture, texture]),
  }
  const describe = (
    groups: GPUBindGroupLayout[],
    code: string,
    strip = false,
    blend?: GPUBlendState
  ): GPURenderPipelineDescriptor => {
    const module = device.createShaderModule({ code })
    return {
      layout: device.createPipelineLayout({ bindGroupLayouts: groups }),
      vertex: { module, entryPoint: 'vertex' },
      fragment: {
        module,
        entryPoint: 'fragment',
        targets: [blend ? { format, blend } : { format }],
      },
      primitive: { topology: strip ? 'triangle-strip' : 'triangle-list' },
    }
  }
  const pipeline = (...args: Parameters<typeof describe>) =>
    device.createRenderPipelineAsync(describe(...args))
  const [framing, downsample, overlay, blended, blur, transition] =
    await Promise.all([
      bySource((kind) =>
        pipeline([layouts[kind], layouts.textured, look], framingShader(kind))
      ),
      bySource((kind) =>
        pipeline([layouts[kind], layouts.pass, look], downsampleShader(kind))
      ),
      bySource((kind) =>
        pipeline(
          [layouts[kind], layouts.textured, look],
          overlayShader(kind, false, false),
          true,
          premultiplied
        )
      ),
      bySource((kind) =>
        pipeline(
          [layouts[kind], layouts.textured, look],
          overlayShader(kind, true, false),
          true
        )
      ),
      pipeline([layouts.image, layouts.pass], blurShader),
      pipeline([layouts.transition], transitionShader),
    ])
  const cutouts = new Map<string, GPURenderPipeline>()
  const cutout = (kind: SourceKind, mixed: boolean) => {
    const key = `${kind}:${mixed}`
    const found = cutouts.get(key)
    if (found) return found
    const created = device.createRenderPipeline(
      describe(
        [layouts[kind], layouts.textured, look, layouts.video],
        overlayShader(kind, mixed, true),
        true,
        mixed ? undefined : premultiplied
      )
    )
    cutouts.set(key, created)
    return created
  }
  const effects = new Map<EffectKind, GPURenderPipeline>()
  const effect = (kind: EffectKind) => {
    const found = effects.get(kind)
    if (found) return found
    const created = device.createRenderPipeline(
      describe([layouts.textured], effectShader(kind, fullscreen))
    )
    effects.set(kind, created)
    return created
  }
  return {
    layouts,
    cutout,
    effect,
    framing,
    downsample,
    overlay,
    blended,
    blur,
    transition,
  }
}
