import { expect, test } from 'bun:test'
import {
  exportIssue,
  recoverInterruptedExport,
  whenEncoderFree,
} from './export-recovery'

const issue = (message: string) =>
  exportIssue(new Error('exportVideo failed\n→ Caused by: ' + message))

test('recognizes wrapped native errors and leaves unknown failures alone', () => {
  expect(issue('The export was cancelled')).toBe('cancelled')
  expect(issue('Disk Full')).toBe('space')
  expect(issue('Disco lleno')).toBe('space')
  expect(issue('Invalid sample cursor')).toBe('unknown')
  expect(exportIssue({ code: 'ERR_EXPORT_PERMISSION' })).toBe('permission')
})

test('a previous export can drain before the next starts', async () => {
  let calls = 0
  const value = await whenEncoderFree(
    new AbortController().signal,
    async () => {
      if (++calls === 1)
        throw new Error('failed → Caused by: An export is already running')
      return 42
    }
  )
  expect(value).toBe(42)
  expect(calls).toBe(2)
})

test('closing the sheet prevents a delayed export', async () => {
  const controller = new AbortController()
  controller.abort()
  let calls = 0
  await expect(
    whenEncoderFree(controller.signal, async () => ++calls)
  ).rejects.toThrow()
  expect(calls).toBe(0)
})

const interrupted = new Error(
  'exportVideo failed → Caused by: Could not export the video → Caused by: Operation Interrupted'
)
const active = {
  currentState: 'active',
  addEventListener: () => ({ remove: () => {} }),
}

test.each([0, 0.194, 0.532, 0.99, 1])(
  'interruptions at progress %s retry only partial encodes',
  async (reached) => {
    let calls = 0
    const progress = {
      reached: () => reached,
      report: (value: number) => expect(value).toBe(0),
    }
    await expect(
      recoverInterruptedExport(
        active,
        new AbortController().signal,
        progress,
        async () => {
          calls++
          throw interrupted
        }
      )
    ).rejects.toThrow('Operation Interrupted')
    expect(calls).toBe(reached > 0 && reached < 0.99 ? 2 : 1)
  }
)

test('closing while suspended releases the subscription and prevents restart', async () => {
  const controller = new AbortController()
  let removed = false
  let calls = 0
  const app = {
    currentState: 'background',
    addEventListener: () => {
      queueMicrotask(() => controller.abort())
      return {
        remove: () => {
          removed = true
        },
      }
    },
  }
  await expect(
    recoverInterruptedExport(
      app,
      controller.signal,
      { reached: () => 0.5, report: () => {} },
      async () => {
        calls++
        throw interrupted
      }
    )
  ).rejects.toThrow('Operation Interrupted')
  expect(removed).toBe(true)
  expect(calls).toBe(1)
})

test.each([0, 0.002380814363221348, 0.5326066880027542, 0.99])(
  'a suspended interruption at %s restarts before finalization only',
  async (reached) => {
    let calls = 0
    const app = {
      currentState: 'inactive',
      addEventListener: (_: 'change', listener: (state: string) => void) => {
        queueMicrotask(() => {
          app.currentState = 'active'
          listener('active')
        })
        return { remove: () => {} }
      },
    }
    const result = recoverInterruptedExport(
      app,
      new AbortController().signal,
      { reached: () => reached, report: () => {} },
      async () => {
        if (++calls === 1)
          throw new Error(
            'exportVideo failed → Caused by: Operación interrumpida'
          )
        expect(app.currentState).toBe('active')
        return 'saved'
      }
    )
    if (reached < 0.99) expect(await result).toBe('saved')
    else await expect(result).rejects.toThrow('Operación interrumpida')
    expect(calls).toBe(reached < 0.99 ? 2 : 1)
  }
)

test('an interruption delivered after resume retries even before the first frame', async () => {
  let calls = 0
  const listeners = new Set<(state: string) => void>()
  const app = {
    currentState: 'active',
    addEventListener: (_: 'change', listener: (state: string) => void) => {
      listeners.add(listener)
      return { remove: () => listeners.delete(listener) }
    },
  }
  const result = await recoverInterruptedExport(
    app,
    new AbortController().signal,
    { reached: () => 0, report: () => {} },
    async () => {
      if (++calls === 1) {
        for (const state of ['inactive', 'background', 'active']) {
          app.currentState = state
          for (const listener of listeners) listener(state)
        }
        throw new Error(
          'exportVideo failed → Caused by: Operación interrumpida'
        )
      }
      expect(listeners.size).toBe(0)
      return 'saved'
    }
  )
  expect(result).toBe('saved')
  expect(calls).toBe(2)
})

test('retry an unavailable iOS exporter once before the first frame', async () => {
  let calls = 0
  const app = {
    currentState: 'active',
    addEventListener: () => ({ remove: () => {} }),
  }
  const result = await recoverInterruptedExport(
    app,
    new AbortController().signal,
    { reached: () => 0, report: () => {} },
    async () => {
      if (++calls === 1)
        throw new Error(
          'exportVideo failed → Caused by: Cannot Complete Action'
        )
      return 'ok'
    }
  )
  expect(result).toBe('ok')
  expect(calls).toBe(2)
})

test.each([0, 0.4])(
  'composition startup retry at progress %s',
  async (reached) => {
    let calls = 0
    const failure = new Error(
      'exportVideo failed → Caused by: The operation couldn’t be completed. (TrimoEngine.TimelineCompositionError error 2.)'
    )
    await expect(
      recoverInterruptedExport(
        {
          currentState: 'active',
          addEventListener: () => ({ remove: () => {} }),
        },
        new AbortController().signal,
        { reached: () => reached, report: () => {} },
        async () => {
          calls++
          throw failure
        }
      )
    ).rejects.toThrow('TimelineCompositionError')
    expect(calls).toBe(reached === 0 ? 2 : 1)
  }
)
