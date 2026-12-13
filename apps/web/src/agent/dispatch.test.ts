import { describe, expect, it } from 'bun:test'
import { AgentError } from '@trimo/agent'
import { agentStore } from './agent-store'
import { createDispatcher } from './dispatch'

describe('agent command dispatch', () => {
  it('validates requests and sends correlated progress and results', async () => {
    const sent: unknown[] = []
    const dispatcher = createDispatcher(
      {
        'state.get': (_params, context) => {
          context.progress(0.5, 'Loading')
          return { revision: 4 }
        },
      },
      (message) => sent.push(message)
    )
    await dispatcher.receive({
      type: 'request',
      id: 'request-1',
      command: 'state.get',
      params: {},
    })
    expect(sent).toEqual([
      { type: 'progress', id: 'request-1', progress: 0.5, message: 'Loading' },
      { type: 'response', id: 'request-1', ok: true, result: { revision: 4 } },
    ])
  })

  it('checks access locally and aborts work whose permission was revoked', async () => {
    let access = { edit: false, export: true }
    const messages: unknown[] = []
    const dispatcher = createDispatcher(
      {
        'edit.apply': () => {
          throw new Error('This handler must not run')
        },
        'export.run': (_params, context) =>
          new Promise<void>((resolve) =>
            context.signal.addEventListener('abort', () => resolve(), {
              once: true,
            })
          ),
      },
      (message) => messages.push(message),
      () => access
    )
    await dispatcher.receive({
      type: 'request',
      id: 'edit',
      command: 'edit.apply',
      params: {},
    })
    const running = dispatcher.receive({
      type: 'request',
      id: 'export',
      command: 'export.run',
      params: {},
    })
    access = { edit: false, export: false }
    dispatcher.updateAccess()
    await running
    expect(messages).toMatchObject([
      { id: 'edit', ok: false, error: { code: 'permission_denied' } },
      { id: 'export', ok: false, error: { code: 'permission_denied' } },
    ])
  })

  it('shows command progress in the agent pill and clears it when done', async () => {
    let finish: (() => void) | undefined
    const dispatcher = createDispatcher(
      {
        'edit.apply': (_params, context) =>
          new Promise<void>((resolve) => {
            finish = resolve
            context.progress(0.4, 'Importing')
          }),
      },
      () => undefined
    )
    const running = dispatcher.receive({
      type: 'request',
      id: 'progress-1',
      command: 'edit.apply',
      params: {},
    })
    expect(agentStore.state.activity).toEqual({
      label: 'Importing',
      fraction: 0.4,
    })
    finish?.()
    await running
    expect(agentStore.state.activity).toBeNull()
  })

  it('clears command progress when the connection closes', async () => {
    let finish: (() => void) | undefined
    const dispatcher = createDispatcher(
      {
        'edit.apply': (_params, context) =>
          new Promise<void>((resolve) => {
            finish = resolve
            context.progress(0.4, 'Importing')
          }),
      },
      () => undefined
    )
    const running = dispatcher.receive({
      type: 'request',
      id: 'progress-close',
      command: 'edit.apply',
      params: {},
    })
    dispatcher.close()
    expect(agentStore.state.activity).toBeNull()
    finish?.()
    await running
  })

  it('uses handlers loaded after the dispatcher is created', async () => {
    let handlers: Record<string, () => unknown> = {}
    const sent: unknown[] = []
    const dispatcher = createDispatcher(
      () => handlers,
      (message) => sent.push(message)
    )
    handlers = { 'state.get': () => ({ revision: 7 }) }
    await dispatcher.receive({
      type: 'request',
      id: 'after-load',
      command: 'state.get',
      params: {},
    })
    expect(sent).toContainEqual({
      type: 'response',
      id: 'after-load',
      ok: true,
      result: { revision: 7 },
    })
  })

  it('maps known command errors and unknown commands to protocol errors', async () => {
    const sent: unknown[] = []
    const dispatcher = createDispatcher(
      {
        'projects.open': () => {
          throw new AgentError(
            'open_failed',
            'Project did not open',
            'Try again'
          )
        },
      },
      (message) => sent.push(message)
    )
    await dispatcher.receive({
      type: 'request',
      id: 'open-1',
      command: 'projects.open',
      params: {},
    })
    await dispatcher.receive({
      type: 'request',
      id: 'unknown-1',
      command: 'not.real',
      params: {},
    })
    expect(sent).toEqual([
      {
        type: 'response',
        id: 'open-1',
        ok: false,
        error: {
          code: 'open_failed',
          message: 'Project did not open',
          hint: 'Try again',
        },
      },
      {
        type: 'response',
        id: 'unknown-1',
        ok: false,
        error: {
          code: 'unsupported_command',
          message: 'Unsupported editor command: not.real',
          hint: 'Update trimo-mcp',
        },
      },
    ])
  })

  it('aborts an active handler when the server sends cancel', async () => {
    const sent: unknown[] = []
    const dispatcher = createDispatcher(
      {
        'ready.wait': (_params, context) =>
          new Promise<void>((resolve) => {
            context.signal.addEventListener('abort', () => resolve(), {
              once: true,
            })
          }),
      },
      (message) => sent.push(message)
    )
    const running = dispatcher.receive({
      type: 'request',
      id: 'job-1',
      command: 'ready.wait',
      params: {},
    })
    await dispatcher.receive({ type: 'cancel', id: 'job-1' })
    await running
    expect(sent).toEqual([])
  })

  it('ignores frames that fail protocol decoding', async () => {
    const dispatcher = createDispatcher({}, () => undefined)
    await expect(dispatcher.receive({ type: 'request', id: 1 })).resolves.toBe(
      false
    )
  })
})
