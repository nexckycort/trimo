import { homedir } from 'node:os'
import { join } from 'node:path'
import { $ } from 'bun'

const NDK_VERSION = '27.1.12297006'
const ANDROID_API = 24
const root = import.meta.dirname
const repo = join(root, '../..')
const jniLibs = join(
  repo,
  'apps/mobile/modules/trimo-engine/android/src/main/jniLibs'
)

const outputs = [
  {
    platform: 'web',
    target: 'wasm32-unknown-unknown',
    built: 'trimo_motion.wasm',
    shipped: join(repo, 'packages/web-engine/src/motion/motion.wasm'),
  },
  ...[
    ['aarch64-linux-android', 'aarch64-linux-android', 'arm64-v8a'],
    ['thumbv7neon-linux-androideabi', 'armv7a-linux-androideabi', 'armeabi-v7a'],
    ['x86_64-linux-android', 'x86_64-linux-android', 'x86_64'],
  ].map(([target, clang, abi]) => ({
    platform: 'android',
    target: target!,
    clang: clang!,
    built: 'libtrimo_motion.so',
    shipped: join(jniLibs, abi!, 'libtrimo_motion.so'),
  })),
]

const platforms = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const check = process.argv.includes('--check')
const selected = outputs.filter(
  (output) => platforms.length === 0 || platforms.includes(output.platform)
)

const linkers = selected.some((output) => output.platform === 'android')
  ? await ndkLinkers()
  : {}

const stale = []
for (const output of selected) {
  await $`cargo build --release --locked --target ${output.target}`
    .cwd(root)
    .env({ ...process.env, ...linkers })
  const bytes = await Bun.file(
    join(root, 'target', output.target, 'release', output.built)
  ).bytes()
  if (!check) {
    await Bun.write(output.shipped, bytes)
    continue
  }
  const shipped = Bun.file(output.shipped)
  const same =
    (await shipped.exists()) &&
    Bun.hash(await shipped.bytes()) === Bun.hash(bytes)
  console.log(`${output.target}: ${same ? 'matches' : 'differs'} (${bytes.length} bytes)`)
  if (!same) stale.push(output.shipped)
}
if (stale.length > 0)
  throw new Error(
    `Stale motion builds, run \`bun packages/motion-rs/build.ts\` and commit them:\n${stale.join('\n')}`
  )

async function ndkLinkers() {
  const ndk =
    process.env.ANDROID_NDK_HOME ??
    join(
      process.env.ANDROID_HOME ?? join(homedir(), 'Android/Sdk'),
      'ndk',
      NDK_VERSION
    )
  const properties = await Bun.file(join(ndk, 'source.properties')).text()
  if (!properties.includes(`Pkg.Revision = ${NDK_VERSION}`))
    throw new Error(`The motion libraries are built with NDK ${NDK_VERSION}, found ${ndk}`)
  const bin = join(ndk, 'toolchains/llvm/prebuilt/linux-x86_64/bin')
  return Object.fromEntries(
    outputs.flatMap((output) =>
      'clang' in output
        ? [
            [
              `CARGO_TARGET_${output.target.toUpperCase().replaceAll('-', '_')}_LINKER`,
              join(bin, `${output.clang}${ANDROID_API}-clang`),
            ],
          ]
        : []
    )
  )
}
