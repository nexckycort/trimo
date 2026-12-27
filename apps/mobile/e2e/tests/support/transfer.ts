import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Device } from '@e2e-dev/mobile'
import {
  contentTag,
  decodeIncomingReply,
  decodeIncomingStatus,
  decodePairReply,
  decodeProject,
  decodeTagsReply,
  decodeTransferInfo,
  parseTransferCode,
  sampleRanges,
  type TransferRpc,
  toProjectArchive,
  toTransferManifest,
  transferFilePath,
  transferRpcPath,
  type TransferManifest,
} from '@trimo/core'
import { adb } from './adb.ts'

const FIXTURES = resolve(import.meta.dirname, '../../fixtures')

export const connectPhone = async (device: Device, code: string) => {
  const phone = forwardPhone(device, code)
  try {
    const paired = await phone.pair(phone.address.secret)
    const token = decodePairReply(paired.body)
    if (!paired.response.ok || token._tag === 'None')
      throw new Error('The phone rejected its displayed transfer code')
    return {
      ...phone,
      client: createClient(phone.baseUrl, token.value.token),
    }
  } catch (error) {
    phone.close()
    throw error
  }
}

export const forwardPhone = (device: Device, code: string) => {
  const address = parseTransferCode(code)
  if (!address) throw new Error('The transfer code is invalid')
  adb(device, 'forward', `tcp:${address.port}`, `tcp:${address.port}`)
  const baseUrl = `http://127.0.0.1:${address.port}`
  const pair = async (secret: string) => {
    const response = await fetch(`${baseUrl}/v1/pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret }),
    })
    return { response, body: (await response.json()) as unknown }
  }
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    adb(device, 'forward', '--remove', `tcp:${address.port}`)
  }
  return { address, baseUrl, close, pair }
}

const readMedia = () => readFileSync(resolve(FIXTURES, 'media/trimo-e2e-a.mp4'))

export const mediaWithNote = (note: string) =>
  Buffer.concat([
    readMedia(),
    Buffer.from('\0\x01\0\0free', 'latin1'),
    Buffer.alloc(65_536 - 8, note),
  ])

export const fileTag = (bytes: Buffer) =>
  contentTag(
    bytes.length,
    Uint8Array.from(
      sampleRanges(bytes.length)
        .reduce(
          (hash, range) => hash.update(bytes.subarray(range.start, range.end)),
          createHash('sha256')
        )
        .digest()
    ).buffer
  )

export const captionProject = (name = 'From PC', media = readMedia()) => {
  const decoded = decodeProject(
    readFileSync(resolve(FIXTURES, 'projects/captions/project.json'), 'utf8')
  )
  if (decoded._tag !== 'Ok') throw new Error('The caption fixture is invalid')
  const archive = toProjectArchive(
    { ...decoded.project, name },
    {
      appVersion: 'e2e',
      now: 1_800_000_000_000,
    }
  )
  const manifest = toTransferManifest(archive, {
    name,
    describe: (entry) => ({
      bytes: media.length,
      kind: entry.path.startsWith('luts/') ? 'lut' : 'video',
      tag: fileTag(media),
    }),
  })
  return {
    manifest,
    files: {
      'project.json': Buffer.from(archive.project),
      'media/a.mp4': media,
    },
  }
}

const createClient = (baseUrl: string, token: string) => {
  const headers = { Authorization: `Bearer ${token}` }
  const rpc = async <A>(
    name: TransferRpc,
    body: unknown,
    decode: (value: unknown) => { _tag: 'None' } | { _tag: 'Some'; value: A }
  ) => {
    const response = await fetch(`${baseUrl}${transferRpcPath(name)}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw new Error(`RPC ${name} returned ${response.status}`)
    const decoded = decode(await response.json())
    if (decoded._tag === 'None')
      throw new Error(`RPC ${name} sent an invalid reply`)
    return decoded.value
  }
  return {
    info: () => rpc('info', {}, decodeTransferInfo),
    incoming: (manifest: TransferManifest) =>
      rpc('incoming', manifest, decodeIncomingReply),
    status: (id: string) => rpc('status', { id }, decodeIncomingStatus),
    finish: () =>
      rpc('finish', {}, (value) => ({ _tag: 'Some' as const, value })),
    tags: (paths: string[]) => rpc('tags', { paths }, decodeTagsReply),
    commit: (id: string) => rpc('commit', { id }, decodeIncomingStatus),
    upload: async (key: string, bytes: Uint8Array, offset: number) =>
      fetch(`${baseUrl}${transferFilePath(key)}?offset=${offset}`, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/octet-stream' },
        body: Uint8Array.from(bytes),
      }),
    download: async (key: string, range?: string) => {
      const response = await fetch(`${baseUrl}${transferFilePath(key)}`, {
        headers: { ...headers, ...(range ? { Range: range } : {}) },
      })
      return { response, bytes: new Uint8Array(await response.arrayBuffer()) }
    },
  }
}
