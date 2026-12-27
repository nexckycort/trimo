import { mkdir } from 'node:fs/promises'
import type { Page } from 'playwright'

export const fixtures = `${import.meta.dir}/../node_modules/.editor-bench/fixtures`
const clips = [
  { name: 'clip1.mp4', source: 'testsrc2', tone: 220 },
  { name: 'clip2.mp4', source: 'smptebars', tone: 440 },
  { name: 'clip3.mp4', source: 'rgbtestsrc', tone: 660 },
]

export const benchClips = async () => {
  await mkdir(fixtures, { recursive: true })
  return Promise.all(
    clips.map(async (clip) => {
      const path = `${fixtures}/${clip.name}`
      if (await Bun.file(path).exists()) return path
      await Bun.$`ffmpeg -hide_banner -loglevel error -y -f lavfi -i ${`${clip.source}=s=1920x1080:r=30`} -f lavfi -i ${`sine=frequency=${clip.tone}:sample_rate=48000`} -t 5 -map 0:v -map 1:a -c:v libx264 -threads 2 -preset veryfast -pix_fmt yuv420p -g 60 -bf 2 -c:a aac -b:a 128k -shortest -movflags +faststart ${path}`
      return path
    })
  )
}

export const waitForProxies = (page: Page) =>
  page.waitForFunction(
    async () => {
      const storage = await navigator.storage.getDirectory()
      const proxies = await storage
        .getDirectoryHandle('proxies')
        .catch(() => null)
      if (!proxies) return false
      return (await Array.fromAsync(proxies.keys())).length >= 3
    },
    null,
    { timeout: 60_000, polling: 250 }
  )
