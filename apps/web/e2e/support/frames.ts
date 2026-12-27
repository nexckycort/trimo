import { ALL_FORMATS, BlobSource, EncodedPacketSink, Input } from 'mediabunny'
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

const encodedVideo = async (path: string) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(Bun.file(path)),
  })
  const track = await input.getPrimaryVideoTrack()
  const config = await track?.getDecoderConfig()
  const description = config?.description
  if (!track || !config || !ArrayBuffer.isView(description))
    throw new Error(`No H.264 video in ${path}`)
  const chunks: { type: 'key' | 'delta'; timestamp: number; data: string }[] =
    []
  for await (const packet of new EncodedPacketSink(track).packets())
    chunks.push({
      type: packet.type,
      timestamp: packet.microsecondTimestamp,
      data: Buffer.from(packet.data).toString('base64'),
    })
  input.dispose()
  return {
    codec: config.codec,
    description: Buffer.from(
      description.buffer,
      description.byteOffset,
      description.byteLength
    ).toString('base64'),
    chunks,
  }
}

export const closestFrames = async (
  page: Page,
  exported: string,
  source: string
) =>
  page.evaluate(
    async (videos) => {
      const canvas = new OffscreenCanvas(360, 640)
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      const pictures = async (video: typeof videos.source) => {
        const shots: Uint8ClampedArray[] = []
        const decoder = new VideoDecoder({
          output: (frame) => {
            context.drawImage(frame, 0, 0, canvas.width, canvas.height)
            frame.close()
            shots.push(
              context.getImageData(0, 0, canvas.width, canvas.height).data
            )
          },
          error: (error) => console.error(error),
        })
        decoder.configure({
          codec: video.codec,
          description: Uint8Array.from(atob(video.description), (letter) =>
            letter.charCodeAt(0)
          ),
        })
        for (const chunk of video.chunks)
          decoder.decode(
            new EncodedVideoChunk({
              ...chunk,
              data: Uint8Array.from(atob(chunk.data), (letter) =>
                letter.charCodeAt(0)
              ),
            })
          )
        await decoder.flush()
        decoder.close()
        return shots
      }
      const exportedShots = await pictures(videos.exported)
      const sourceShots = await pictures(videos.source)
      return exportedShots.map((shot, at) => {
        const original = sourceShots[at]
        if (!original) return -1
        const closer = [at - 1, at + 1].find((index) => {
          const score = sourceShots[index]?.reduce((total, value, pixel) => {
            const own = original[pixel] ?? 0
            const seen = shot[pixel] ?? 0
            return Math.abs(value - own) < 40
              ? total
              : total + Math.abs(value - seen) - Math.abs(own - seen)
          }, 0)
          return score !== undefined && score < 0
        })
        return closer ?? at
      })
    },
    {
      exported: await encodedVideo(exported),
      source: await encodedVideo(source),
    }
  )
