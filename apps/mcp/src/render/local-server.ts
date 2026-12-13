import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { HeadlessEvent, type HeadlessManifest } from '@trimo/agent'
import { Schema } from 'effect'

type RenderEvent = typeof HeadlessEvent.Type
const decodeEvent = Schema.decodeUnknownSync(
  Schema.fromJsonString(HeadlessEvent)
)

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}

export const startRenderServer = async (options: {
  dist: string
  manifest: typeof HeadlessManifest.Type
  files: readonly string[]
  staging: string
  event: (event: RenderEvent) => void
}) => {
  const token = randomBytes(32).toString('hex')
  const credential = Buffer.from(`Bearer ${token}`)
  let origin = ''
  let output = 'pending' as 'pending' | 'receiving' | 'written'
  const server = createServer((req, res) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Cache-Control', 'no-store')
    void handle(req, res).catch((error: unknown) => {
      if (res.headersSent) res.destroy()
      else res.writeHead(500).end()
      options.event({
        type: 'error',
        message: error instanceof Error ? error.message : String(error),
      })
    })
  })
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.headers.host !== new URL(origin).host) {
      res.writeHead(403).end()
      return
    }
    const path = new URL(req.url ?? '/', origin).pathname
    if (
      path === '/manifest' ||
      path === '/events' ||
      path === '/output' ||
      path.startsWith('/inputs/')
    ) {
      const actual = Buffer.from(req.headers.authorization ?? '')
      if (
        actual.length !== credential.length ||
        !timingSafeEqual(actual, credential)
      ) {
        res.writeHead(403).end()
        return
      }
      if (req.method === 'GET' && path === '/manifest') {
        res
          .writeHead(200, { 'Content-Type': 'application/json' })
          .end(JSON.stringify(options.manifest))
        return
      }
      if (req.method === 'GET' && /^\/inputs\/\d+$/.test(path)) {
        const index = Number(path.slice('/inputs/'.length))
        const file = options.files[index]
        if (file)
          return sendFile(file, options.manifest.inputs[index]?.mime, res)
      }
      if (req.method === 'PUT' && path === '/output' && output === 'pending') {
        output = 'receiving'
        await pipeline(req, createWriteStream(options.staging, { flags: 'wx' }))
        output = 'written'
        res.writeHead(204).end()
        return
      }
      if (req.method === 'POST' && path === '/events') {
        const event = decodeEvent(await readEvent(req))
        if (event.type === 'complete' && output !== 'written')
          throw new Error('The renderer did not send an output file')
        res.writeHead(204).end()
        options.event(event)
        return
      }
      res.writeHead(404).end()
      return
    }
    if (req.method !== 'GET') {
      res.writeHead(405).end()
      return
    }
    const asset = resolve(options.dist, `.${decodeURIComponent(path)}`)
    if (!asset.startsWith(options.dist + sep)) {
      res.writeHead(404).end()
      return
    }
    await sendFile(asset, types[extname(asset)], res)
  }

  await new Promise<void>((done, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => done())
  })
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('Cannot start local renderer')
  origin = `http://127.0.0.1:${address.port}`
  return {
    url: `${origin}/render.html#${token}`,
    close: () =>
      new Promise<void>((done) => {
        server.close(() => done())
        server.closeAllConnections()
      }),
  }
}

const sendFile = async (
  path: string,
  mime: string | undefined,
  res: ServerResponse
) => {
  const file = await stat(path).catch(() => null)
  if (!file?.isFile()) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': mime ?? 'application/octet-stream',
    'Content-Length': file.size,
  })
  await pipeline(createReadStream(path), res)
}

const readEvent = async (req: IncomingMessage) => {
  req.setEncoding('utf8')
  let text = ''
  for await (const chunk of req) {
    if (typeof chunk !== 'string') continue
    text += chunk
    if (text.length > 32_768)
      throw new Error('The render event exceeds its size limit')
  }
  return text
}
