import { describe, expect, it } from 'bun:test'
import { formatTransferCode } from '@trimo/core'
import { connectPhone, readLocalNetworkPermission } from './phone-client'

const redirectedFetch =
  (port: number) => (input: string | URL, init?: RequestInit) => {
    const url = new URL(input.toString())
    return fetch(`http://127.0.0.1:${port}${url.pathname}${url.search}`, {
      ...(init?.method && { method: init.method }),
      ...(init?.headers && { headers: init.headers }),
      ...(init?.body !== undefined && { body: init.body }),
      ...(init?.signal && { signal: init.signal }),
    })
  }

describe('local network transfer permission', () => {
  it('does not query permission on loopback', async () => {
    let queried = false
    const result = await readLocalNetworkPermission(
      'http://localhost:5173',
      async () => {
        queried = true
        return { state: 'prompt' }
      }
    )
    expect(result).toBe('unsupported')
    expect(queried).toBe(false)
  })

  it('preserves supported permission states and handles unsupported queries', async () => {
    expect(
      await readLocalNetworkPermission(
        'https://trimo-web.pages.dev',
        async () => ({ state: 'denied' })
      )
    ).toBe('denied')
    expect(
      await readLocalNetworkPermission(
        'https://trimo-web.pages.dev',
        async () => ({ state: 'prompt' })
      )
    ).toBe('prompt')
    expect(
      await readLocalNetworkPermission(
        'https://trimo-web.pages.dev',
        async () => {
          throw Error()
        }
      )
    ).toBe('unsupported')
  })
})

describe('phone client', () => {
  it('pairs and validates info before returning a phone client', async () => {
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 45671,
      fetch(request) {
        if (new URL(request.url).pathname === '/v1/pair')
          return Response.json({ token: 'a'.repeat(43) })
        expect(request.headers.get('authorization')).toBe(
          `Bearer ${'a'.repeat(43)}`
        )
        return Response.json({
          protocol: 1,
          platform: 'android',
          appVersion: '1.0.0',
          projectVersion: 1,
          archiveFormatVersion: 1,
          decoders: [],
          offer: null,
        })
      },
    })
    const request = redirectedFetch(45671)
    const code = formatTransferCode({
      host: '192.168.1.2',
      port: 45671,
      secret: '123456',
    })
    const result = await connectPhone(code, request, 'http://localhost:5173')
    expect(result._tag).toBe('Ok')
    if (result._tag === 'Ok')
      await expect(result.phone.info()).resolves.toMatchObject({
        platform: 'android',
      })
    server.stop(true)
  })

  it('distinguishes malformed and rejected pairing codes', async () => {
    expect((await connectPhone('bad', fetch, 'http://localhost'))._tag).toBe(
      'BadCode'
    )
    const server = Bun.serve({
      hostname: '127.0.0.1',
      port: 45672,
      fetch: () => new Response(null, { status: 403 }),
    })
    const code = formatTransferCode({
      host: '192.168.1.2',
      port: 45672,
      secret: '123456',
    })
    const request = redirectedFetch(45672)
    expect((await connectPhone(code, request, 'http://localhost'))._tag).toBe(
      'WrongCode'
    )
    server.stop(true)
  })
})

it('closing the dialog cancels the pending pairing request before reading info', async () => {
  const controller = new AbortController()
  const code = formatTransferCode({
    host: '192.168.1.2',
    port: 45671,
    secret: '123456',
  })
  const paths: string[] = []
  const result = await connectPhone(
    code,
    async (url, init) => {
      paths.push(new URL(url).pathname)
      controller.abort()
      init?.signal?.throwIfAborted()
      return Response.json({ token: 'a'.repeat(43) })
    },
    'http://localhost',
    controller.signal
  )
  expect(paths).toEqual(['/v1/pair'])
  expect(result._tag).toBe('Unreachable')
})
