import { $ } from 'bun'

const built = new URL(
  './target/wasm32-unknown-unknown/release/trimo_motion.wasm',
  import.meta.url
)
const shipped = new URL('../src/motion/motion.wasm', import.meta.url)

await $`cargo build --release --locked`.cwd(import.meta.dirname)
const bytes = await Bun.file(built).bytes()

if (process.argv.includes('--check')) {
  const current = await Bun.file(shipped).bytes()
  if (Bun.hash(bytes) !== Bun.hash(current))
    throw new Error(
      'src/motion/motion.wasm is stale: run `bun run build:motion` and commit it'
    )
  console.log(`motion.wasm matches the build (${bytes.length} bytes)`)
} else {
  await Bun.write(shipped, bytes)
}
