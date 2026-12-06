import { expect, test } from 'bun:test'
import { Option } from 'effect'
import {
  addBrandColor,
  addBrandMedia,
  type BrandMedia,
  rememberColor,
  toggleBrandFont,
} from './brand-kit.ts'
import {
  activeKit,
  createKit,
  decodeBrandLibrary,
  defaultBrandLibrary,
  deleteKit,
  duplicateKit,
  encodeBrandLibrary,
  migrateLegacyBrandKit,
  renameKit,
  setActiveKit,
  unusedMediaFiles,
  updateActiveKit,
} from './brand-library.ts'

const logo: BrandMedia = {
  id: 'm1',
  category: 'logos',
  file: 'm1.png',
  width: 512,
  height: 256,
}

const base = defaultBrandLibrary('k1', 'Personal')
const two = createKit(base, 'k2', ' Clients ')

test('a new kit is named, trimmed and becomes the active one', () => {
  expect(two.kits.map((kit) => kit.name)).toEqual(['Personal', 'Clients'])
  expect(activeKit(two).id).toBe('k2')
  expect(createKit(base, 'k2', '  ')).toBe(base)
})

test('edits go to the active kit only', () => {
  const edited = updateActiveKit(two, (kit) =>
    addBrandColor(kit, 'c1', '#ff0000')
  )
  expect(edited.kits[0]?.colors).toEqual([])
  expect(edited.kits[1]?.colors.map((color) => color.hex)).toEqual(['#ff0000'])
  expect(updateActiveKit(two, (kit) => kit)).toBe(two)
})

test('switching to a missing or already active kit changes nothing', () => {
  expect(setActiveKit(two, 'k2')).toBe(two)
  expect(setActiveKit(two, 'missing')).toBe(two)
  expect(activeKit(setActiveKit(two, 'k1')).id).toBe('k1')
})

test('an unknown active id falls back to the first kit', () => {
  expect(activeKit({ ...two, activeId: 'gone' }).id).toBe('k1')
})

test('a kit is renamed, and a blank name is ignored', () => {
  expect(renameKit(two, 'k1', ' Me ').kits[0]?.name).toBe('Me')
  expect(renameKit(two, 'k1', ' ')).toBe(two)
  expect(renameKit(two, 'k1', 'Personal')).toBe(two)
})

test('a duplicated kit copies every resource and becomes active', () => {
  const source = updateActiveKit(base, (kit) =>
    addBrandMedia(toggleBrandFont(kit, 'Anton-Regular'), [logo])
  )
  const copy = duplicateKit(source, 'k1', 'k3', 'Personal copy')
  expect(activeKit(copy)).toEqual({
    ...activeKit(source),
    id: 'k3',
    name: 'Personal copy',
  })
  expect(duplicateKit(source, 'missing', 'k3', 'x')).toBe(source)
})

test('deleting the active kit activates the first one left', () => {
  const deleted = deleteKit(two, 'k2')
  expect(deleted.kits.map((kit) => kit.id)).toEqual(['k1'])
  expect(deleted.activeId).toBe('k1')
  expect(deleteKit(two, 'k1').activeId).toBe('k2')
})

test('the last kit cannot be deleted', () => {
  expect(deleteKit(base, 'k1')).toBe(base)
  expect(deleteKit(base, 'missing')).toBe(base)
})

test('a media file is unused once no kit lists it', () => {
  const withLogo = updateActiveKit(base, (kit) => addBrandMedia(kit, [logo]))
  const copied = duplicateKit(withLogo, 'k1', 'k2', 'Copy')
  expect(unusedMediaFiles(copied, deleteKit(copied, 'k2'))).toEqual([])
  expect(unusedMediaFiles(withLogo, base)).toEqual(['m1.png'])
})

test('a saved library decodes back to the same values', () => {
  const saved = rememberColor(
    updateActiveKit(two, (kit) =>
      addBrandMedia(addBrandColor(kit, 'c1', '#00ff00'), [logo])
    ),
    '#123456'
  )
  expect(decodeBrandLibrary(encodeBrandLibrary(saved))).toEqual(
    Option.some(saved)
  )
})

test('a damaged, invalid or empty library does not decode', () => {
  expect(Option.isNone(decodeBrandLibrary('{"kits":'))).toBe(true)
  expect(
    Option.isNone(decodeBrandLibrary(encodeBrandLibrary({ ...base, kits: [] })))
  ).toBe(true)
  expect(
    Option.isNone(decodeBrandLibrary(JSON.stringify({ ...base, version: 3 })))
  ).toBe(true)
})

const LEGACY_V1 = JSON.stringify({
  colors: [{ id: 'c1', hex: '#ff8800', name: 'Orange' }],
  fonts: ['Anton-Regular'],
  recent: ['#00ff00'],
})

test('a single-kit file from before multiple kits becomes the first kit', () => {
  const migrated = migrateLegacyBrandKit(LEGACY_V1, 'k1', 'My brand')
  expect(migrated).toEqual({
    version: 2,
    activeId: 'k1',
    kits: [
      {
        id: 'k1',
        name: 'My brand',
        colors: [{ id: 'c1', hex: '#ff8800', name: 'Orange' }],
        fonts: ['Anton-Regular'],
        media: [],
      },
    ],
    recent: ['#00ff00'],
  })
  expect(decodeBrandLibrary(encodeBrandLibrary(migrated))).toEqual(
    Option.some(migrated)
  )
})

test('a damaged single-kit file migrates to an empty kit', () => {
  expect(migrateLegacyBrandKit('{"colors":', 'k1', 'My brand')).toEqual(
    defaultBrandLibrary('k1', 'My brand')
  )
})
