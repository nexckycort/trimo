import { expect, test } from 'bun:test'
import { enWebTransfer } from '../src/en-web-transfer.ts'
import { esWebTransfer } from '../src/es-web-transfer.ts'

test('web project transfer has localized entry points and recovery text', () => {
  expect(enWebTransfer.transfer.receive).toBe('Receive from phone')
  expect(enWebTransfer.transfer.send).toBe('Send to phone')
  expect(esWebTransfer.transfer.receive).toBe('Recibir del celular')
  expect(esWebTransfer.transfer.send).toBe('Enviar al celular')
  expect(esWebTransfer.transfer.interrupted).toContain(
    'continuar desde donde quedó'
  )
})
