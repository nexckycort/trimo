import type { Page } from 'playwright'

export const videoFrame = async (page: Page, path: string, seconds: number) => {
  const video = Buffer.from(await Bun.file(path).arrayBuffer())
  return page.evaluate(
    async ({ base64, time }) => {
      const player = document.createElement('video')
      player.muted = true
      player.src = `data:video/mp4;base64,${base64}`
      await new Promise((resolve, reject) => {
        player.addEventListener('loadeddata', resolve, { once: true })
        player.addEventListener(
          'error',
          () => reject(new Error('Cannot decode the exported video')),
          { once: true }
        )
      })
      player.currentTime = time
      await new Promise((resolve) =>
        player.addEventListener('seeked', resolve, { once: true })
      )
      const canvas = document.createElement('canvas')
      canvas.width = player.videoWidth
      canvas.height = player.videoHeight
      canvas.getContext('2d')!.drawImage(player, 0, 0)
      return canvas.toDataURL('image/png').replace(/^[^,]*,/, '')
    },
    { base64: video.toString('base64'), time: seconds }
  )
}

export const changedPixels = (
  page: Page,
  first: string,
  second: string,
  region: 'left' | 'right' | 'all' = 'all'
) =>
  page.evaluate(
    async ({ shots, side }) => {
      const [a, b] = await Promise.all(
        shots.map(async (base64) => {
          const image = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${base64}`)).blob()
          )
          const canvas = new OffscreenCanvas(image.width, image.height)
          const context = canvas.getContext('2d')!
          context.drawImage(image, 0, 0)
          const width =
            side === 'all' ? image.width : Math.floor(image.width / 2)
          return context.getImageData(
            side === 'right' ? width : 0,
            0,
            width,
            image.height
          ).data
        })
      )
      if (!a || !b || a.length !== b.length)
        throw new Error('Frames must have matching dimensions')
      return a.filter(
        (value, index) =>
          index % 4 === 0 && Math.abs(value - (b[index] ?? 0)) > 40
      ).length
    },
    { shots: [first, second], side: region }
  )
