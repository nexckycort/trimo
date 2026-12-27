import { Schema } from 'effect'
import type { Page } from 'playwright'
import { root } from './app'

type JsonObject = Record<string, unknown>
type Message = {
  id?: string | number | undefined
  method?: string | undefined
  params?: unknown
  result?: unknown
  error?: unknown
}

export const startMcp = (env: Record<string, string> = {}) => {
  const child = Bun.spawn(['bun', `${root}/../mcp/src/cli.ts`, '--no-open'], {
    cwd: root,
    env: { ...process.env, ...env },
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const pending = new Map<
    number,
    { resolve: (message: Message) => void; reject: (error: Error) => void }
  >()
  const progress: JsonObject[] = []
  const reader = child.stdout.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let nextId = 0
  let nextProgressToken = 0
  const read = async () => {
    try {
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        buffer += decoder.decode(chunk.value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        lines.filter(Boolean).forEach((line) => receive(line))
      }
      pending.forEach(({ reject }) => reject(new Error('MCP server exited')))
      pending.clear()
    } catch (error) {
      pending.forEach(({ reject }) =>
        reject(error instanceof Error ? error : new Error(String(error)))
      )
      pending.clear()
    }
  }
  const receive = (line: string) => {
    const message = Schema.decodeUnknownSync(
      Schema.Struct({
        id: Schema.optional(Schema.Union([Schema.String, Schema.Number])),
        method: Schema.optional(Schema.String),
        params: Schema.optional(Schema.Unknown),
        result: Schema.optional(Schema.Unknown),
        error: Schema.optional(Schema.Unknown),
      })
    )(JSON.parse(line))
    if (message.method === 'notifications/progress') {
      progress.push(record(message.params))
      return
    }
    if (typeof message.id !== 'number') return
    pending.get(message.id)?.resolve(message)
    pending.delete(message.id)
  }
  void read()

  const request = async (method: string, params: JsonObject = {}) => {
    const id = ++nextId
    const response = new Promise<Message>((resolve, reject) =>
      pending.set(id, { resolve, reject })
    )
    await child.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`
    )
    await child.stdin.flush()
    const message = await response
    if (message.error) throw new Error(JSON.stringify(message.error))
    return record(message.result)
  }

  const tool = async (name: string, args: JsonObject = {}) => {
    const result = await request('tools/call', {
      name,
      arguments: args,
      _meta: { progressToken: ++nextProgressToken },
    })
    if (result.isError === true) {
      const content = Array.isArray(result.content) ? result.content : []
      const message = content
        .map((item) => record(item).text)
        .find((text): text is string => typeof text === 'string')
      throw new Error(message ?? `${name} failed`)
    }
    const content = Array.isArray(result.content) ? result.content : []
    const text = content
      .map((item) => record(item).text)
      .find((value): value is string => typeof value === 'string')
    const value = record(
      result.structuredContent ?? (text ? JSON.parse(text) : {})
    )
    return {
      value,
      images: content.flatMap((item) => {
        const block = record(item)
        return block.type === 'image' && typeof block.data === 'string'
          ? [block.data]
          : []
      }),
    }
  }

  return {
    progress,
    initialize: async () => {
      const result = await request('initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'trimo-web-e2e', version: '0.1.0' },
      })
      await child.stdin.write(
        `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`
      )
      await child.stdin.flush()
      return result
    },
    tool,
    stop: async () => {
      if (child.exitCode !== null) return
      child.kill('SIGTERM')
      const ended = await Promise.race([
        child.exited.then(() => true),
        Bun.sleep(1_000).then(() => false),
      ])
      if (!ended) child.kill('SIGKILL')
      await child.exited
    },
  }
}

const record = (value: unknown) =>
  Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown))(value)

export const pairAgent = async (
  page: Page,
  mcp: ReturnType<typeof startMcp>,
  extraPermissions: readonly string[] = []
) => {
  await mcp.initialize()
  const pairing = await mcp.tool('connect', { open: false, wait: false })
  const code = Schema.decodeUnknownSync(
    Schema.Struct({ pairingCode: Schema.String })
  )(pairing.value).pairingCode
  await page.goto(`/#agent=${code}`)
  const consent = page.getByRole('alertdialog')
  await consent.waitFor()
  await consent.getByRole('checkbox', { name: 'Allow edits' }).check()
  for (const name of extraPermissions)
    await consent.getByRole('checkbox', { name }).check()
  await consent.getByRole('button', { name: 'Connect', exact: true }).click()
  await mcp.tool('connect', { open: false, timeoutMs: 20_000 })
  await page.getByText('Agent connected', { exact: true }).waitFor()
  return code
}
