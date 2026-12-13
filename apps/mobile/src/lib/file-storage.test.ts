import { expect, test } from 'bun:test'
import { createFileStorage, fileName } from './file-storage'

const memoryFiles = () => {
  const files = new Map<string, string>()
  const fileFor = (name: string) => ({
    get exists() {
      return files.has(name)
    },
    textSync: () => files.get(name) ?? '',
    write: async (text: string) => {
      files.set(name, text)
    },
    delete: () => {
      files.delete(name)
    },
  })
  return { files, storage: createFileStorage(fileFor) }
}

test('returns null for a key never written', () => {
  expect(memoryFiles().storage.getItem('nexo:pk_1:flags')).toBeNull()
})

test('reads back what it wrote, one file per key', async () => {
  const { files, storage } = memoryFiles()
  await storage.setItem('nexo:pk_1:flags', '{"a":true}')
  await storage.setItem('nexo:pk_1:queue', '[]')
  expect(storage.getItem('nexo:pk_1:flags')).toBe('{"a":true}')
  expect(storage.getItem('nexo:pk_1:queue')).toBe('[]')
  expect(files.size).toBe(2)
})

test('overwrites and removes a key', async () => {
  const { storage } = memoryFiles()
  await storage.setItem('nexo:pk_1:anon', 'first')
  await storage.setItem('nexo:pk_1:anon', 'second')
  expect(storage.getItem('nexo:pk_1:anon')).toBe('second')
  storage.removeItem('nexo:pk_1:anon')
  storage.removeItem('nexo:pk_1:anon')
  expect(storage.getItem('nexo:pk_1:anon')).toBeNull()
})

test('turns a key into a safe file name', () => {
  expect(fileName('nexo:pk_prod_abc/1:flags')).toBe(
    'nexo%3Apk_prod_abc%2F1%3Aflags.json'
  )
})
