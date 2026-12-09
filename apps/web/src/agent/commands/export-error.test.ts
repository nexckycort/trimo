import { expect, test } from 'bun:test'
import { AgentError } from '@trimo/agent'
import { exportFailure } from './export-error'

test('maps an unavailable WebGPU adapter to an unsupported export', () => {
  const error = exportFailure(new Error('WebGPU is unavailable'))
  expect(error).toMatchObject({
    code: 'unsupported_export',
    message: 'This browser does not have a WebGPU adapter for export',
  })
  expect(error instanceof AgentError).toBe(true)
})

test('preserves unrelated export failures', () => {
  const error = new Error('render failed')
  expect(exportFailure(error)).toBe(error)
})
