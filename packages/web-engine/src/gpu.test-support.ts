import type { Page } from 'playwright'

export const launchGpuChromium = async (
  headless: boolean,
  extraArgs: string[] = []
) => {
  const { chromium } = await import('playwright')
  const executablePath = process.env.TRIMO_CHROMIUM_PATH
  return chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    headless,
    args: [
      '--enable-unsafe-webgpu',
      '--enable-features=Vulkan',
      '--use-angle=vulkan',
      ...extraArgs,
    ],
  })
}

export const gpuAdapter = (page: Page) =>
  page.evaluate(async () => {
    const gpu = await navigator.gpu?.requestAdapter()
    if (!gpu) throw new Error('No WebGPU adapter')
    return {
      vendor: gpu.info.vendor,
      architecture: gpu.info.architecture,
      isFallbackAdapter: gpu.info.isFallbackAdapter,
    }
  })
