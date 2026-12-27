import { chromium } from 'playwright'

export const launchChromium = (extraArgs: string[]) => {
  const useGl = process.argv.includes('--gl')
  const executablePath = process.env.TRIMO_CHROMIUM_PATH
  return chromium.launch({
    ...(executablePath ? { executablePath } : { channel: 'chromium' }),
    headless: !process.argv.includes('--headed'),
    args: [
      '--enable-unsafe-webgpu',
      `--enable-features=${useGl ? '' : 'Vulkan,'}AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks`,
      ...(useGl
        ? ['--use-gl=angle', '--use-angle=gl']
        : ['--use-angle=vulkan']),
      ...extraArgs,
    ],
  })
}
