import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createInterface } from 'node:readline'
import { Option, Schema } from 'effect'
import { cleanupDownloads } from './bridge/download.js'
import { startBridgeHost } from './bridge/host.js'
import { createSession } from './bridge/session.js'
import type { Config } from './config.js'
import { parseInvocation } from './iteration-commands.js'
import { openBrowser } from './open-browser.js'
import { packageVersion } from './package-version.js'
import { createTools } from './server.js'
import { normalizeTimes } from './tools/readable-time.js'

const CliImage = Schema.Struct({
  mime: Schema.Literals(['image/jpeg', 'image/png']),
  data: Schema.String,
  width: Schema.Number,
  height: Schema.Number,
  timeUs: Schema.Number,
})
const decodeCliImage = Schema.decodeUnknownOption(CliImage)

export async function runIterationCLI(args: readonly string[], config: Config) {
  let bridge: ReturnType<typeof startBridgeHost>
  const session = createSession(async () => bridge.pairingUrl())
  bridge = startBridgeHost({
    editorUrl: config.editorUrl,
    extraOrigins: config.allowOrigins,
    version: packageVersion,
    onController: (socket, commands, app, features, access) =>
      session.attach(socket, commands, app, features, access),
  })
  const abort = new AbortController(),
    cancel = () => abort.abort()
  process.once('SIGINT', cancel)
  process.once('SIGTERM', cancel)
  const tools = createTools(session, bridge, config.open)
  try {
    const url = await bridge.pairingUrl()
    process.stderr.write(`Pair Trimo: ${url}\n`)
    if (config.open) openBrowser(url)
    if (!(await bridge.waitForController(60_000)))
      throw new Error('No editor connected within 60 seconds')
    const call = async (request: {
      name: string
      input?: unknown
      imageDir?: string | undefined
    }) => {
      abort.signal.throwIfAborted()
      const tool = tools.find((t) => t.name === request.name)
      if (!tool) throw new Error(`Unknown tool ${request.name}`)
      const value = Schema.decodeUnknownSync(tool.input)(
        await normalizeTimes(
          Schema.decodeUnknownSync(
            Schema.Record(Schema.String, Schema.Unknown)
          )(request.input ?? {}),
          session,
          abort.signal
        )
      )
      const result = await tool.run(value, {
        signal: abort.signal,
        onProgress: (p, m) =>
          process.stderr.write(`${Math.round(p * 100)}% ${m ?? ''}\n`),
      })
      if (result && typeof result === 'object') {
        const record = Object.fromEntries(Object.entries(result))
        const raw = Array.isArray(record.images)
          ? record.images
          : typeof record.data === 'string' && typeof record.mime === 'string'
            ? [result]
            : []
        if (raw.length) {
          const dir = resolve(request.imageDir ?? 'trimo-inspections')
          await mkdir(dir, { recursive: true })
          const images = await Promise.all(
            raw.map(async (v, i) => {
              const decoded = decodeCliImage(v)
              if (Option.isNone(decoded))
                throw new Error('Invalid image response')
              const image = decoded.value
              const path = join(
                dir,
                `${request.name}-${crypto.randomUUID()}-${i}.${image.mime === 'image/png' ? 'png' : 'jpg'}`
              )
              await writeFile(path, Buffer.from(image.data, 'base64'), {
                flag: 'wx',
              })
              return {
                mime: image.mime,
                width: image.width,
                height: image.height,
                timeUs: image.timeUs,
                path,
              }
            })
          )
          const meta = Object.fromEntries(
            Object.entries(record).filter(
              ([key]) => key !== 'data' && key !== 'images'
            )
          )
          return { ...meta, images }
        }
      }
      return result
    }
    if (args[0] === 'batch') {
      const entries = JSON.parse(await readFile(args[1] ?? '', 'utf8'))
      if (!Array.isArray(entries) || entries.length > 200)
        throw new Error('Batch must be an array of at most 200 tool requests')
      for (const entry of entries) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- batch requests run in order, each on the previous result.
        const result = await call(entry)
        process.stdout.write(
          JSON.stringify({ name: entry.name, result }) + '\n'
        )
      }
    } else if (args[0] === 'shell') {
      const lines = createInterface({
        input: process.stdin,
        crlfDelay: Infinity,
      })
      abort.signal.addEventListener('abort', () => lines.close(), {
        once: true,
      })
      for await (const line of lines) {
        if (!line.trim()) continue
        try {
          const entry = JSON.parse(line)
          const result = await call(entry)
          process.stdout.write(
            JSON.stringify({ name: entry.name, result }) + '\n'
          )
        } catch (error) {
          process.stdout.write(
            JSON.stringify({
              error: error instanceof Error ? error.message : String(error),
            }) + '\n'
          )
        }
      }
    } else {
      const result = await call(parseInvocation(args))
      process.stdout.write(JSON.stringify(result, null, 2) + '\n')
    }
  } catch (error) {
    process.stderr.write(
      `${error instanceof Error ? error.message : String(error)}\n`
    )
    process.exitCode = 1
  } finally {
    process.removeListener('SIGINT', cancel)
    process.removeListener('SIGTERM', cancel)
    await bridge.close()
    await cleanupDownloads()
  }
}
