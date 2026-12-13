import { beforeEach, describe, expect, it } from 'bun:test'
import { READ_AGENT_ACCESS } from '@trimo/agent/access'
import { agentStore } from './agent-store'
import {
  cancelPairingRequest,
  PAIRING_STORAGE_KEY,
  parsePairingInput,
  pairingFromUrl,
  readPairingLink,
} from './pairing-link'

const token = 'a'.repeat(43)
const code = `8765.${token}`

beforeEach(() => {
  agentStore.setState(() => ({
    status: 'idle',
    pairing: null,
    pendingPairing: null,
    activity: null,
    access: READ_AGENT_ACCESS,
  }))
})

describe('pairing links', () => {
  it('accepts pairing codes and links and rejects malformed input', () => {
    expect(parsePairingInput(code)).toEqual({ port: 8765, token })
    expect(
      parsePairingInput(`https://trimo-web.pages.dev/#agent=${code}`)
    ).toEqual({
      port: 8765,
      token,
    })
    expect(parsePairingInput('http://[')).toBeNull()
  })

  it('reads and removes a fragment pairing code', () => {
    const result = pairingFromUrl(
      `https://trimo-web.pages.dev/editor#agent=${code}`
    )
    expect(result).toEqual({
      pairing: { port: 8765, token },
      hadPairing: true,
      cleanUrl: '/editor',
    })
  })

  it('removes only the agent query from the fragment', () => {
    const result = pairingFromUrl(
      `https://trimo-web.pages.dev/#tab=projects&agent=${code}`
    )
    expect(result.cleanUrl).toBe('/#tab=projects')
    expect(result.pairing).toEqual({ port: 8765, token })
  })

  it('accepts the agent search parameter and rejects malformed codes', () => {
    expect(
      pairingFromUrl(`https://trimo-web.pages.dev/?agent=${code}`).pairing
    ).toEqual({ port: 8765, token })
    expect(
      pairingFromUrl('https://trimo-web.pages.dev/#agent=bad').pairing
    ).toBeNull()
  })

  it('sets consent and strips the pairing link before the router starts', () => {
    const replaced: string[] = []
    const pairing = readPairingLink({
      location: { href: `https://trimo-web.pages.dev/#agent=${code}` },
      history: {
        replaceState: (_data, _unused, url) => replaced.push(String(url)),
      },
      sessionStorage: { getItem: () => null },
    })
    expect(pairing).toEqual({ port: 8765, token })
    expect(replaced).toEqual(['/'])
    expect(agentStore.state.pendingPairing).toEqual({ port: 8765, token })
  })

  it('keeps the active session when another pairing is cancelled', () => {
    const active = { port: 8765, token }
    const access = { edit: true, export: true }
    agentStore.setState((state) => ({
      ...state,
      status: 'connected',
      pairing: active,
      access,
    }))
    readPairingLink({
      location: {
        href: `https://trimo-web.pages.dev/#agent=9999.${'b'.repeat(43)}`,
      },
      history: { replaceState: () => undefined },
      sessionStorage: { getItem: () => null },
    })
    expect(agentStore.state.pendingPairing).toEqual({
      port: 9999,
      token: 'b'.repeat(43),
    })
    cancelPairingRequest()
    expect(agentStore.state).toMatchObject({
      status: 'connected',
      pairing: active,
      pendingPairing: null,
      access,
    })
  })

  it('resumes the saved pairing behind the consent for a new link', () => {
    const access = { edit: true, export: false }
    const next = { port: 9999, token: 'b'.repeat(43) }
    const pairing = readPairingLink({
      location: {
        href: `https://trimo-web.pages.dev/#agent=9999.${next.token}`,
      },
      history: { replaceState: () => undefined },
      sessionStorage: {
        getItem: (key) =>
          key === PAIRING_STORAGE_KEY ? JSON.stringify({ code, access }) : null,
      },
    })
    expect(pairing).toEqual(next)
    expect(agentStore.state).toMatchObject({
      status: 'resume',
      pairing: { port: 8765, token },
      pendingPairing: next,
      access,
    })
  })

  it('does not open consent for a malformed pairing link', () => {
    const replaced: string[] = []
    expect(
      readPairingLink({
        location: { href: 'https://trimo-web.pages.dev/#agent=garbage' },
        history: {
          replaceState: (_data, _unused, url) => replaced.push(String(url)),
        },
        sessionStorage: { getItem: () => null },
      })
    ).toBeNull()
    expect(replaced).toEqual(['/'])
    expect(agentStore.state.status).toBe('idle')
    expect(agentStore.state.pairing).toBeNull()
  })

  it('resumes only a valid pairing saved after consent', () => {
    const pairing = readPairingLink({
      location: { href: 'https://trimo-web.pages.dev/' },
      history: { replaceState: () => undefined },
      sessionStorage: {
        getItem: (key) => (key === PAIRING_STORAGE_KEY ? code : null),
      },
    })
    expect(pairing).toEqual({ port: 8765, token })
    expect(agentStore.state.status).toBe('resume')
  })

  it('continues without a saved pairing when session storage is blocked', () => {
    const pairing = readPairingLink({
      location: { href: 'https://trimo-web.pages.dev/' },
      history: { replaceState: () => undefined },
      sessionStorage: {
        getItem: () => {
          throw new DOMException('Blocked', 'SecurityError')
        },
      },
    })
    expect(pairing).toBeNull()
    expect(agentStore.state.status).toBe('idle')
  })
})
