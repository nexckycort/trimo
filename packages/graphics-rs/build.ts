import { join } from 'node:path'
import { $ } from 'bun'

const root = import.meta.dirname
const shipped = join(root, '../../apps/mcp/src/graphics/graphics.wasm')
const check = process.argv.includes('--check')

await $`cargo build --release --locked --target wasm32-unknown-unknown`.cwd(root)
const bytes = await Bun.file(
  join(root, 'target/wasm32-unknown-unknown/release/trimo_graphics.wasm')
).bytes()

if (!check) {
  await Bun.write(shipped, bytes)
  process.exit(0)
}
const file = Bun.file(shipped)
const same = (await file.exists()) && Bun.hash(await file.bytes()) === Bun.hash(bytes)
console.log(`wasm32-unknown-unknown: ${same ? 'matches' : 'differs'} (${bytes.length} bytes)`)
if (!same)
  throw new Error(
    `Stale graphics build, run \`bun packages/graphics-rs/build.ts\` and commit it:\n${shipped}`
  )
