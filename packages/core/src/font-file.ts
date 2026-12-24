export const MAX_FONT_BYTES = 20 * 1024 * 1024

export type FontFormat = 'ttf' | 'otf'

export type ParsedFont =
  | { _tag: 'Ok'; format: FontFormat; name: string | null }
  | { _tag: 'Invalid' }

const HEADER_BYTES = 12
const RECORD_BYTES = 16
const TRUETYPE = 0x00010000
const APPLE_TRUETYPE = 0x74727565
const OPENTYPE_CFF = 0x4f54544f
const HEAD_MAGIC = 0x5f0f3cf5
const REQUIRED = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name']
const FULL_NAME = 4
const FAMILY_NAME = 1
const WINDOWS = 3
const UNICODE = 0

type Table = { offset: number; length: number }

export const parseFont = (bytes: Uint8Array): ParsedFont => {
  const invalid = { _tag: 'Invalid' } as const
  if (bytes.length < HEADER_BYTES || bytes.length > MAX_FONT_BYTES)
    return invalid
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const version = view.getUint32(0)
  if (![TRUETYPE, APPLE_TRUETYPE, OPENTYPE_CFF].includes(version))
    return invalid
  const count = view.getUint16(4)
  if (count === 0 || HEADER_BYTES + count * RECORD_BYTES > bytes.length)
    return invalid
  const tables = readTables(view, count)
  const complete =
    REQUIRED.every((tag) => tables.has(tag)) &&
    (tables.has('glyf')
      ? tables.has('loca')
      : tables.has('CFF ') || tables.has('CFF2'))
  const inside = [...tables.values()].every(
    (table) => table.offset + table.length <= bytes.length
  )
  if (!complete || !inside || !hasHead(view, tables.get('head')!))
    return invalid
  return {
    _tag: 'Ok',
    format: tables.has('glyf') ? 'ttf' : 'otf',
    name: readName(view, tables.get('name')!),
  }
}

const readTables = (view: DataView, count: number) =>
  new Map<string, Table>(
    Array.from({ length: count }, (_, index) => {
      const at = HEADER_BYTES + index * RECORD_BYTES
      return [
        String.fromCharCode(
          ...[0, 1, 2, 3].map((byte) => view.getUint8(at + byte))
        ),
        { offset: view.getUint32(at + 8), length: view.getUint32(at + 12) },
      ]
    })
  )

const hasHead = (view: DataView, head: Table) =>
  head.length >= 54 && view.getUint32(head.offset + 12) === HEAD_MAGIC

const readName = (view: DataView, table: Table) => {
  if (table.length < 6) return null
  const strings = table.offset + view.getUint16(table.offset + 4)
  const end = table.offset + table.length
  const count = Math.min(
    view.getUint16(table.offset + 2),
    Math.floor((table.length - 6) / 12)
  )
  const names = Array.from({ length: count }, (_, index) => {
    const at = table.offset + 6 + index * 12
    return {
      wide: [WINDOWS, UNICODE].includes(view.getUint16(at)),
      nameId: view.getUint16(at + 6),
      length: view.getUint16(at + 8),
      start: strings + view.getUint16(at + 10),
    }
  }).filter((name) => name.start + name.length <= end)
  const picked = [FULL_NAME, FAMILY_NAME]
    .flatMap((nameId) => names.filter((name) => name.nameId === nameId))
    .sort((a, b) => Number(b.wide) - Number(a.wide))
    .at(0)
  if (!picked) return null
  const step = picked.wide ? 2 : 1
  const text = Array.from(
    { length: Math.floor(picked.length / step) },
    (_, index) =>
      String.fromCharCode(
        picked.wide
          ? view.getUint16(picked.start + index * 2)
          : view.getUint8(picked.start + index)
      )
  )
    .join('')
    .trim()
  return text || null
}
