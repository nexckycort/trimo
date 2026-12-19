import { expect, test } from 'bun:test'
import { en, es } from '@trimo/i18n'
import { themes } from '@trimo/theme'
import { transferPage } from './transfer-page'

test('the fallback page escapes labels and keeps the script self-contained', () => {
  const page = transferPage({
    strings: { ...en.transfer, title: '<img src=x onerror=alert(1)>' },
    colors: themes.dark,
  })
  expect(page).toContain('&lt;img src=x onerror=alert(1)&gt;')
  expect(page).not.toContain('<img src=x onerror=alert(1)>')
  expect(page).not.toMatch(/https?:\/\//)
  expect(new TextEncoder().encode(page).byteLength).toBeLessThan(12_000)
  expect(page).toContain("replace(/[\\s-]/g,'')")
  expect(page).toContain(
    'file.slice(offset,Math.min(offset+16*1024*1024,file.size))'
  )
  expect(page).toContain('JSON.stringify({secret:normalized.slice(10)})')
})

test('the fallback page works with Spanish copy and the dark palette', () => {
  const page = transferPage({ strings: es.transfer, colors: themes.dark })
  expect(page).toContain('Conecta con tu celular')
  expect(page).toContain('Envía un proyecto .trimo a tu celular')
  expect(page).toContain('Conectar con PC')
  expect(page).toContain(themes.dark.background)
})
