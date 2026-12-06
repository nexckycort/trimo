import { VideoSample } from 'mediabunny'
import { scaleVideoShader } from './compose/shaders.ts'
import { createYuvFrames } from './export/yuv.ts'

const US_PER_SECOND = 1_000_000

export const proxySurface = async (
  width: number,
  height: number,
  rotation: number
) =>
  (await webGpuSurface(width, height, rotation).catch(() => null)) ??
  canvasSurface(width, height)

const canvasSurface = (width: number, height: number) => {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  })
  if (!context) throw new Error('Could not initialize the proxy canvas')
  return {
    scale: (sample: VideoSample) => {
      try {
        sample.draw(context, 0, 0, width, height)
        return Promise.resolve(
          new VideoSample(canvas, {
            timestamp: Math.max(0, sample.timestamp),
            duration: sample.duration,
          })
        )
      } finally {
        sample.close()
      }
    },
    close: () => {},
  }
}

const webGpuSurface = async (
  width: number,
  height: number,
  rotation: number
) => {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter || adapter.info.isFallbackAdapter) return null
  const device = await adapter.requestDevice()
  const format = navigator.gpu.getPreferredCanvasFormat()
  const state: { lost: Error | null } = { lost: null }
  void device.lost.then((info) => {
    if (info.reason !== 'destroyed') state.lost = new Error(info.message)
  })
  try {
    const yuv = createYuvFrames(device, format, width, height)
    const module = device.createShaderModule({ code: scaleVideoShader })
    const pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'vertex' },
      fragment: {
        module,
        entryPoint: 'fragment',
        constants: { rotation },
        targets: [{ format }],
      },
    })
    const sampler = device.createSampler({
      minFilter: 'linear',
      magFilter: 'linear',
    })
    let external: GPUExternalTextureDescriptor | undefined
    const image: GPUBindGroupEntry = { binding: 0, resource: sampler }
    const binding = {
      layout: pipeline.getBindGroupLayout(0),
      entries: [image, { binding: 1, resource: sampler }],
    }
    const pass = {
      colorAttachments: [
        {
          view: yuv.target.createView(),
          loadOp: 'clear' as const,
          storeOp: 'store' as const,
        },
      ],
    }
    const commands: GPUCommandBuffer[] = []
    const submit = async (sample: VideoSample) => {
      const timing = {
        timestamp: Math.max(0, Math.round(sample.timestamp * US_PER_SECOND)),
        duration: Math.round(sample.duration * US_PER_SECOND),
      }
      try {
        await yuv.ready()
        if (state.lost) throw state.lost
        const frame = sample.toVideoFrame()
        try {
          external ??= { source: frame }
          external.source = frame
          image.resource = device.importExternalTexture(external)
          const group = device.createBindGroup(binding)
          image.resource = sampler
          const encoder = device.createCommandEncoder()
          const render = encoder.beginRenderPass(pass)
          render.setPipeline(pipeline)
          render.setBindGroup(0, group)
          render.draw(3)
          render.end()
          commands[0] = encoder.finish()
          device.queue.submit(commands)
          commands.length = 0
        } finally {
          frame.close()
        }
      } finally {
        sample.close()
      }
      return { captured: yuv.capture(timing) }
    }
    let submitted: Promise<unknown> = Promise.resolve()
    return {
      scale(sample: VideoSample) {
        const next = submitted.then(() => submit(sample))
        submitted = next.catch(() => undefined)
        return next.then(
          async (result) => new VideoSample(await result.captured)
        )
      },
      close: () => {
        yuv.dispose()
        device.destroy()
      },
    }
  } catch (error) {
    device.destroy()
    throw error
  }
}
