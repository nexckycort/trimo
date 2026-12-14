import { expect, test } from 'bun:test'
import { sweepDryRunUploads } from './dry-run-uploads'

test('sweeping removes stale upload directories and preserves a locked directory', async () => {
  const entries = new Set(['stale', 'active'])
  const held = new Set(['agent-dry-run/active'])
  const staging = {
    values: async function* () {
      yield* Array.from(entries, (name) => ({ name, kind: 'directory' }))
    },
    removeEntry: async (name: string, options: { recursive: boolean }) => {
      expect(held.has(`agent-dry-run/${name}`)).toBe(true)
      expect(options.recursive).toBe(true)
      entries.delete(name)
    },
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      storage: {
        getDirectory: async () => ({
          getDirectoryHandle: async () => staging,
          removeEntry: async () => entries.clear(),
        }),
      },
      locks: {
        request: async (
          name: string,
          options: { ifAvailable: boolean },
          use: (lock: { name: string } | null) => Promise<void>
        ) => {
          expect(options.ifAvailable).toBe(true)
          if (held.has(name)) return use(null)
          held.add(name)
          await use({ name })
          held.delete(name)
        },
      },
    },
  })
  try {
    await sweepDryRunUploads()
    expect([...entries]).toEqual(['active'])
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
  }
})
