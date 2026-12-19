import {
  decodePairReply,
  decodeTransferInfo,
  parseTransferCode,
  TRANSFER_PAIR_PATH,
  type TransferInfo,
  transferFilePath,
  transferRpcPath,
  type TransferRpc,
} from '@trimo/core'

type PermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported'
type Fetch = (input: string | URL, init?: RequestInit) => Promise<Response>
export type Phone = ReturnType<typeof createPhone>
export type PhoneConnectResult =
  | { _tag: 'Ok'; phone: Phone; info: TransferInfo }
  | { _tag: 'BadCode' }
  | { _tag: 'PermissionDenied' }
  | { _tag: 'WrongCode' }
  | { _tag: 'Locked' }
  | { _tag: 'Unreachable' }
  | { _tag: 'Incompatible' }

export const readLocalNetworkPermission = async (
  origin: string,
  query: (name: 'local-network') => Promise<{ state: string }>
): Promise<PermissionState> => {
  if (isLoopbackOrigin(origin)) return 'unsupported'
  return Promise.resolve()
    .then(() => query('local-network'))
    .then(({ state }) =>
      state === 'granted' || state === 'prompt' || state === 'denied'
        ? state
        : 'unsupported'
    )
    .catch(() => 'unsupported')
}

export const connectPhone = async (
  code: string,
  request: Fetch = fetch,
  origin = location.origin
): Promise<PhoneConnectResult> => {
  const parsed = parseTransferCode(code)
  if (!parsed) return { _tag: 'BadCode' }
  const permission = await readLocalNetworkPermission(origin, (name) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Chrome exposes this permission before DOM typings do.
    navigator.permissions.query({ name: name as PermissionName })
  )
  if (permission === 'denied') return { _tag: 'PermissionDenied' }
  const base = `http://${parsed.host}:${parsed.port}`
  const init = withLocalAddressSpace
  const paired = await request(
    `${base}${TRANSFER_PAIR_PATH}`,
    init({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: parsed.secret }),
      signal: AbortSignal.timeout(10_000),
    })
  ).catch(() => null)
  if (!paired) return { _tag: 'Unreachable' }
  if (paired.status === 403) return { _tag: 'WrongCode' }
  if (paired.status === 429) return { _tag: 'Locked' }
  if (!paired.ok) return { _tag: 'Unreachable' }
  const pairBody = await paired.json().catch(() => null)
  const decodedPair = decodePairReply(pairBody)
  if (decodedPair._tag === 'None') return { _tag: 'Incompatible' }
  const phone = createPhone(base, decodedPair.value.token, request, init)
  return phone.info().then(
    (info) =>
      info
        ? { _tag: 'Ok' as const, phone, info }
        : { _tag: 'Incompatible' as const },
    () => ({ _tag: 'Unreachable' as const })
  )
}

const withLocalAddressSpace = (options: RequestInit): RequestInit =>
  Object.assign(options, { targetAddressSpace: 'local' })

const createPhone = (
  base: string,
  token: string,
  request: Fetch,
  init: (options: RequestInit) => RequestInit
) => {
  const rpc = async (name: TransferRpc, body: unknown): Promise<unknown> => {
    const response = await request(
      `${base}${transferRpcPath(name)}`,
      init({
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      })
    )
    if (!response.ok) throw new TypeError('phone request failed')
    return response.json()
  }
  return {
    info: async () => {
      const response = await rpc('info', {}).catch((error: unknown) =>
        error instanceof SyntaxError ? null : Promise.reject(error)
      )
      const decoded = decodeTransferInfo(response)
      return decoded._tag === 'None' ? null : decoded.value
    },
    rpc,
    download: (key: string, offset: number, signal?: AbortSignal) =>
      request(
        `${base}${transferFilePath(key)}`,
        init({
          headers: {
            Authorization: `Bearer ${token}`,
            ...(offset > 0 && { Range: `bytes=${offset}-` }),
          },
          ...(signal && { signal }),
        })
      ),
    upload: async (
      key: string,
      blob: Blob,
      offset: number,
      signal?: AbortSignal
    ) => {
      const response = await request(
        `${base}${transferFilePath(key)}?offset=${offset}`,
        init({
          method: 'PUT',
          headers: { Authorization: `Bearer ${token}` },
          body: blob,
          ...(signal && { signal }),
        })
      )
      const body = await response.json().catch(() => null)
      const received = receivedBytes(body)
      if (received === null) throw new TypeError('invalid phone reply')
      if (response.status === 409)
        return { _tag: 'Conflict' as const, received }
      if (!response.ok) throw new TypeError('phone request failed')
      return { _tag: 'Ok' as const, received }
    },
  }
}

const receivedBytes = (body: unknown) =>
  typeof body === 'object' &&
  body !== null &&
  'received' in body &&
  typeof body.received === 'number' &&
  Number.isInteger(body.received) &&
  body.received >= 0
    ? body.received
    : null

const isLoopbackOrigin = (origin: string) => {
  const { protocol, hostname } = new URL(origin)
  return (
    (protocol === 'http:' || protocol === 'https:') &&
    (hostname === 'localhost' || hostname === '127.0.0.1')
  )
}
