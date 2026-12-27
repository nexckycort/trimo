import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import {
  contentTag,
  decodePairRequest,
  decodeTagsRequest,
  decodeTransferManifest,
  ARCHIVE_FORMAT_VERSION,
  formatTransferCode,
  isPrivateIpv4,
  isTransferOrigin,
  PROJECT_VERSION,
  sampleRanges,
  transferFileKey,
  transferToken,
  type TransferInfo,
  type TransferManifest,
  type VideoDecoder,
} from '@trimo/core'

export const privateAddress = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .find(
    (address) =>
      address.family === 'IPv4' &&
      !address.internal &&
      isPrivateIpv4(address.address)
  )?.address

const responseHeaders = (origin: string) => ({
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'authorization, content-type, range',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Expose-Headers': 'Content-Range, Content-Length',
  'Cross-Origin-Resource-Policy': 'cross-origin',
})

const output = (origin: string, body: unknown, status = 200) =>
  Response.json(body, { status, headers: responseHeaders(origin) })

export const fileTag = async (bytes: Uint8Array) =>
  contentTag(
    bytes.length,
    await crypto.subtle.digest(
      'SHA-256',
      Buffer.concat(
        sampleRanges(bytes.length).map((range) =>
          bytes.subarray(range.start, range.end)
        )
      )
    )
  )

export const startFakePhone = async (options: {
  beforeDownload?: (path: string) => Promise<void>
  decoders?: VideoDecoder[]
  dropDownloadOnceAfterBytes?: number
  dropUploadOnceAfterBytes?: number
  library?: Map<string, string>
  loseLibraryOnCommit?: boolean
  origin: string
  outdated?: boolean
  projectVersion?: number
}) => {
  if (!privateAddress) throw new Error('No private IPv4 address is available')
  const work = await mkdtemp(
    join(process.env.TMPDIR ?? '/tmp', 'trimo-fake-phone-')
  )
  let pairAttempts = 0
  let locked = false
  let token = ''
  let offerId: string | null = null
  let offer: TransferManifest | null = null
  let incomingId = ''
  let incoming: TransferManifest | null = null
  let committed = false
  let commitCalls = 0
  let droppedDownload = false
  let droppedUpload = false
  const uploadOffsets: number[] = []
  const downloadRanges: number[] = []
  const downloads: string[] = []
  const contentChecks: string[] = []
  const tagRequests: string[][] = []
  let infoCalls = 0
  const uploads: string[] = []
  const pathFor = (id: string, path: string) =>
    join(work, 'incoming', id, ...path.split('/'))
  const currentReceived = async (manifest: TransferManifest, id: string) =>
    Object.fromEntries(
      await Promise.all(
        manifest.files.map(async (file) => [
          file.path,
          file.tag && options.library?.get(file.path) === file.tag
            ? file.bytes
            : await readFile(pathFor(id, file.path)).then(
                (bytes) => bytes.byteLength,
                () => 0
              ),
        ])
      )
    )
  const server = Bun.serve({
    hostname: '0.0.0.0',
    port: 0,
    async fetch(request) {
      const origin = request.headers.get('origin') ?? ''
      if (!isTransferOrigin(origin) || origin !== options.origin)
        return new Response(null, { status: 403 })
      const headers = responseHeaders(origin)
      if (request.method === 'OPTIONS') return new Response(null, { headers })
      const url = new URL(request.url)
      if (url.pathname === '/v1/pair' && request.method === 'POST') {
        if (locked) return output(origin, {}, 429)
        const decoded = decodePairRequest(
          await request.json().catch(() => null)
        )
        if (decoded._tag === 'None' || decoded.value.secret !== '123456') {
          pairAttempts += 1
          if (pairAttempts >= 5) locked = true
          return output(origin, {}, locked ? 429 : 403)
        }
        token = transferToken(crypto.getRandomValues(new Uint8Array(32)))
        return output(origin, { token })
      }
      if (request.headers.get('authorization') !== `Bearer ${token}` || !token)
        return output(origin, {}, 401)
      if (url.pathname.startsWith('/v1/rpc/')) {
        const name = decodeURIComponent(url.pathname.slice('/v1/rpc/'.length))
        const body = await request.json().catch(() => null)
        if (name === 'info') {
          infoCalls += 1
          return output(origin, info())
        }
        if (name === 'finish' && !options.outdated) return output(origin, {})
        if (name === 'tags' && !options.outdated) {
          const decoded = decodeTagsRequest(body)
          if (decoded._tag === 'None' || !offerId)
            return output(origin, {}, 400)
          const id = offerId
          tagRequests.push([...decoded.value.paths])
          return output(origin, {
            tags: Object.fromEntries(
              await Promise.all(
                decoded.value.paths.map(async (path) => [
                  path,
                  await fileTag(await readFile(pathFor(id, path))),
                ])
              )
            ),
          })
        }
        if (name === 'incoming') {
          const decoded = decodeTransferManifest(body)
          if (decoded._tag === 'None') return output(origin, {}, 400)
          if (
            !incoming ||
            JSON.stringify(incoming) !== JSON.stringify(decoded.value)
          ) {
            incomingId = `incoming-${Date.now()}`
            incoming = decoded.value
            committed = false
          }
          return output(origin, {
            _tag: 'Accepted',
            id: incomingId,
            received: await currentReceived(incoming, incomingId),
          })
        }
        if (
          name === 'status' &&
          isRecord(body) &&
          body.id === incomingId &&
          incoming
        ) {
          if (committed) return output(origin, { _tag: 'Done', result: 'Ok' })
          return output(origin, {
            _tag: 'Receiving',
            received: await currentReceived(incoming, incomingId),
          })
        }
        if (name === 'commit' && isRecord(body) && body.id === incomingId) {
          commitCalls += 1
          if (options.loseLibraryOnCommit) options.library?.clear()
          const received = incoming
            ? await currentReceived(incoming, incomingId)
            : {}
          if (
            incoming?.files.some((file) => received[file.path] !== file.bytes)
          )
            return output(origin, { _tag: 'Receiving', received })
          committed = true
          return output(origin, { accepted: true })
        }
        return output(origin, {}, 404)
      }
      const key = transferFileKey(url.pathname)
      if (!key) return output(origin, {}, 404)
      if (
        request.method === 'GET' &&
        key.startsWith('offer/') &&
        offerId &&
        offer
      ) {
        const path = key.slice('offer/'.length)
        if (!offer.files.some((file) => file.path === path))
          return output(origin, {}, 404)
        await options.beforeDownload?.(path)
        const bytes = await readFile(pathFor(offerId, path)).catch(() => null)
        if (!bytes) return output(origin, {}, 404)
        const range = /^bytes=(\d+)-(\d*)$/.exec(
          request.headers.get('range') ?? ''
        )
        const offset = range ? Number(range[1]) : 0
        const isCheck = Boolean(range?.[2])
        const end = isCheck ? Number(range?.[2]) + 1 : bytes.byteLength
        const remaining = end - offset
        if (isCheck) contentChecks.push(path)
        if (!isCheck) downloadRanges.push(offset)
        if (!isCheck) downloads.push(path)
        const dropAt = options.dropDownloadOnceAfterBytes
        const shouldDrop =
          !isCheck &&
          !droppedDownload &&
          dropAt !== undefined &&
          remaining > dropAt
        const body = new ReadableStream<Uint8Array>({
          pull(controller) {
            if (shouldDrop) {
              droppedDownload = true
              controller.enqueue(bytes.subarray(offset, offset + (dropAt ?? 0)))
              controller.close()
              return
            }
            controller.enqueue(bytes.subarray(offset, end))
            controller.close()
          },
        })
        return new Response(body, {
          status: range ? 206 : 200,
          headers: {
            ...headers,
            'Accept-Ranges': 'bytes',
            'Content-Length': `${shouldDrop ? (dropAt ?? 0) : remaining}`,
            ...(range && {
              'Content-Range': `bytes ${offset}-${end - 1}/${bytes.byteLength}`,
            }),
          },
        })
      }
      if (request.method === 'PUT' && key.startsWith('incoming/') && incoming) {
        const [, id, ...parts] = key.split('/')
        const path = parts.join('/')
        if (
          id !== incomingId ||
          !incoming.files.some((file) => file.path === path)
        )
          return output(origin, {}, 404)
        const offset = Number(url.searchParams.get('offset'))
        if (!Number.isInteger(offset) || offset < 0)
          return output(origin, {}, 400)
        uploadOffsets.push(offset)
        uploads.push(path)
        const target = pathFor(incomingId, path)
        const existing = await readFile(target).catch(() => new Uint8Array())
        if (offset !== existing.byteLength)
          return output(origin, { received: existing.byteLength }, 409)
        const body = request.body
        if (!body) return output(origin, { received: existing.byteLength }, 400)
        const chunk = new Uint8Array(await new Response(body).arrayBuffer())
        const dropAt = options.dropUploadOnceAfterBytes
        if (
          !droppedUpload &&
          dropAt !== undefined &&
          chunk.byteLength > dropAt
        ) {
          droppedUpload = true
          const partial = new Uint8Array(existing.byteLength + dropAt)
          partial.set(existing)
          partial.set(chunk.subarray(0, dropAt), existing.byteLength)
          await mkdir(
            join(work, 'incoming', incomingId, ...path.split('/').slice(0, -1)),
            { recursive: true }
          )
          await writeFile(target, partial)
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.error()
              },
            }),
            { headers }
          )
        }
        const result = new Uint8Array(existing.byteLength + chunk.byteLength)
        result.set(existing)
        result.set(chunk, existing.byteLength)
        await mkdir(
          join(work, 'incoming', incomingId, ...path.split('/').slice(0, -1)),
          { recursive: true }
        )
        await writeFile(target, result)
        return output(origin, { received: result.byteLength })
      }
      return output(origin, {}, 404)
    },
  })
  const code = formatTransferCode({
    host: privateAddress,
    port: Number(server.url.port),
    secret: '123456',
  })
  const wrongCode = formatTransferCode({
    host: privateAddress,
    port: Number(server.url.port),
    secret: '654321',
  })
  return {
    code,
    commitCalls: () => commitCalls,
    downloadRanges,
    contentChecks,
    tagRequests,
    downloads,
    infoCalls: () => infoCalls,
    uploads,
    setOfferFromReceived: () => {
      if (!incoming) throw new Error('No incoming project to offer')
      offer = incoming
      offerId = incomingId
    },
    uploadedFiles: async () =>
      incoming && incomingId
        ? Promise.all(
            incoming.files.map(async (file) => ({
              path: file.path,
              bytes: await readFile(pathFor(incomingId, file.path)).then(
                (value) => value.byteLength,
                () => 0
              ),
            }))
          )
        : [],
    uploadedBytes: async (path: string) =>
      incoming && incomingId
        ? readFile(pathFor(incomingId, path)).catch(() => null)
        : null,
    uploadOffsets,
    wrongCode,
    stop: async () => {
      server.stop(true)
      await rm(work, { recursive: true, force: true })
    },
  }

  function info(): TransferInfo {
    return {
      protocol: 1,
      platform: 'android',
      appVersion: 'e2e',
      projectVersion: options.projectVersion ?? PROJECT_VERSION,
      archiveFormatVersion: ARCHIVE_FORMAT_VERSION,
      decoders: options.decoders ?? [],
      offer,
    }
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
