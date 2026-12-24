import { createCompositor } from './compose/compositor.ts'
import type { ComposeFrame, ImageLayer } from './compose/layers.ts'

export type {
  ComposeFrame,
  ImageLayer,
  Layer,
  VideoLayer,
} from './compose/layers.ts'
export type Renderer = Awaited<ReturnType<typeof createRenderer>>

export const createRenderer = async (canvas: OffscreenCanvas) => {
  const adapter = await navigator.gpu?.requestAdapter()
  const context = canvas.getContext('webgpu')
  if (!adapter || !context) throw new Error('WebGPU is unavailable')
  const device = await adapter.requestDevice()
  const format = navigator.gpu.getPreferredCanvasFormat()
  context.configure({
    device,
    format,
    alphaMode: 'opaque',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  })
  const compositor = await createCompositor(device, format).catch(
    (error: unknown) => {
      device.destroy()
      throw error
    }
  )

  return {
    configure: compositor.configure,
    prepareLook: compositor.prepareLook,
    prepareTexts: (timeUs: number) =>
      compositor.prepareTexts(timeUs, canvas.width, canvas.height),
    setTextFonts: compositor.setTextFonts,
    refreshFonts: compositor.refreshFonts,
    takeMissingFonts: compositor.takeMissingFonts,
    textBytes: compositor.textBytes,
    selectFilters: compositor.selectFilters,
    device,
    format,
    draw(frame: ComposeFrame, output?: GPUTexture) {
      compositor.draw(output ?? context.getCurrentTexture(), frame)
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
          { texture, premultipliedAlpha: true },
          size
        )
        return {
          kind: 'image',
          texture,
          group: device.createBindGroup({
            layout: compositor.imageLayout,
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
      compositor.dispose()
      device.destroy()
    },
  }
}
