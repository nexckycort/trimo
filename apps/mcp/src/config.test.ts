import { expect, test } from 'bun:test'
import { parseConfig } from './config.ts'

test('reads editor URL and origin allowlist options', () => {
  expect(
    parseConfig(['--editor-url', 'http://localhost:5173'], {
      TRIMO_MCP_ALLOW_ORIGIN: 'https://a.test, https://b.test',
    })
  ).toMatchObject({
    editorUrl: 'http://localhost:5173',
    allowOrigins: ['https://a.test', 'https://b.test'],
  })
})

test('honors no-open and help flags', () =>
  expect(parseConfig(['--no-open', '--help'], {})).toMatchObject({
    open: false,
    help: true,
  }))
