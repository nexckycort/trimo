import { expect, test } from 'bun:test'
import { en, es } from './index.ts'

test('transfer copy is available in English and Spanish', () => {
  expect(en.transfer.title).toBe('Connect to your phone')
  expect(es.transfer.title).toContain('celular')
  expect(es.transfer.locked).toContain('PC')
  expect(es.transfer.screenTitle).toBe('Conectar con el PC')
  expect(es.transfer.stepChooseDirection).toContain('Recibir del celular')
  expect(es.transfer.sendToPc).toBe('Enviar al PC')
})
