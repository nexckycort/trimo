import { expect, test } from 'bun:test'
import { AgentError } from '@trimo/agent'
import { renderErrorMessage } from './render-error'

test('a render error keeps the hint with the valid choices', () => {
  expect(
    renderErrorMessage(
      new AgentError(
        'unsupported_export',
        'This project cannot export at 25 fps',
        'Choose one of 24, 30 fps'
      )
    )
  ).toBe('This project cannot export at 25 fps. Choose one of 24, 30 fps')
  expect(renderErrorMessage(new Error('Missing media'))).toBe('Missing media')
  expect(renderErrorMessage('stopped')).toBe('stopped')
})
