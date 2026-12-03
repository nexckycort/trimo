import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cwd } from 'node:process'

export const screens = {
  editor: screen('editor'),
  home: screen('home'),
  export: screen('export'),
}

function screen(name: string) {
  const file = join(cwd(), 'public', 'screens', `${name}.png`)
  if (!existsSync(file)) return undefined
  const png = readFileSync(file)
  return {
    src: `/screens/${name}.png`,
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
  }
}
