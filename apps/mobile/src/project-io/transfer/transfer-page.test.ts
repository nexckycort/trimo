import { expect, test } from 'bun:test'
import { runInNewContext } from 'node:vm'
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
})

test('the fallback page works with Spanish copy and the dark palette', () => {
  const page = transferPage({ strings: es.transfer, colors: themes.dark })
  expect(page).toContain('Conecta con tu celular')
  expect(page).toContain('Envía un proyecto .trimo a tu celular')
  expect(page).toContain('Conectar con PC')
  expect(page).toContain(themes.dark.background)
})

test('the fallback pairs with only the secret, unlocks downloads and resumes in chunks', async () => {
  const page = transferPage({ strings: en.transfer, colors: themes.dark })
  const source = page.match(/<script>(.*)<\/script>/s)?.[1]
  if (!source) throw new Error('Missing script')
  const handlers = new Map<
    string,
    (event: { preventDefault: () => void }) => Promise<void>
  >()
  const chunk = 16 * 1024 * 1024
  const file = {
    name: 'Cut.trimo',
    size: chunk + 6,
    slice: (start: number, end: number) => ({ start, end }),
  }
  const nodes = new Map<string, { textContent: string; disabled: boolean }>()
  const document = {
    getElementById: (id: string) => {
      const node = {
        value: 'abcd efgh-jklm-npqr',
        files: [file],
        disabled: false,
        textContent: '',
        addEventListener: (
          name: string,
          handler: (event: { preventDefault: () => void }) => Promise<void>
        ) => handlers.set(id + name, handler),
      }
      nodes.set(id, node)
      return node
    },
  }
  const location = { href: '' }
  const bodies: unknown[] = []
  const responses = [
    { token: 'token' },
    { offer: { name: 'Cut', files: [{ bytes: 10 }] } },
    { _tag: 'Ready', key: 'archive/Cut.trimo' },
    { _tag: 'Accepted', id: 'a', key: 'upload/a.trimo' },
    { _tag: 'Receiving', received: { archive: 2 } },
    { received: chunk + 2 },
    { received: file.size },
    { _tag: 'Done', result: 'Ok' },
  ]
  runInNewContext(source, {
    document,
    location,
    fetch: async (_: string, init: { body: unknown }) => {
      bodies.push(init.body)
      return Response.json(responses.shift())
    },
  })
  const event = { preventDefault: () => {} }
  await handlers.get('connect-formsubmit')?.(event)
  expect(bodies[0]).toBe(JSON.stringify({ secret: '1MNPQR' }))
  const label = nodes.get('offer-name')?.textContent
  expect(label).toContain('Cut')
  await handlers.get('downloadclick')?.(event)
  expect(location.href).toBe('/v1/files/archive/Cut.trimo?t=token')
  expect(nodes.get('download')?.disabled).toBe(false)
  expect(nodes.get('offer-name')?.textContent).toBe(label)
  await handlers.get('upload-formsubmit')?.(event)
  expect(bodies.slice(5, 7)).toEqual([
    { start: 2, end: chunk + 2 },
    { start: chunk + 2, end: file.size },
  ])
  expect(nodes.get('upload-message')?.textContent).toBe(en.transfer.imported)
})
