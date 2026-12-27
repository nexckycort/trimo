import { expect, test } from 'bun:test'

const run = (tags: string, options: Record<string, string>) =>
  Bun.spawnSync(
    [
      'bash',
      '-c',
      `git() { [[ "$TAGS" == *"$(basename "$4")"* ]]; }
       eas() { echo "$BUILDS"; }
       source ./plan-mobile.sh android-hash "$IOS"`,
    ],
    {
      cwd: import.meta.dir,
      env: {
        ...process.env,
        TAGS: tags,
        BUILDS: '[]',
        MODE: 'auto',
        IOS: 'ios-hash',
        REQUESTED_PLATFORM: 'all',
        LAST_TAG: 'mobile/v1.2.3',
        GITHUB_STEP_SUMMARY: '/dev/null',
        ...options,
      },
    }
  )

const plan = (tags: string, options: Record<string, string> = {}) => {
  const result = run(tags, options)
  expect(result.exitCode, result.stderr.toString()).toBe(0)
  return result.stdout.toString().trim().split('\n')
}

test('only the platform with a new fingerprint needs a store build', () => {
  expect(plan('android-hash')).toEqual([
    'android=update',
    'ios=build',
    'ota=android',
  ])
  expect(plan('ios-hash')).toEqual(['android=build', 'ios=update', 'ota=ios'])
})

test('an Android build in progress does not block the iOS update', () => {
  expect(plan('ios-hash', { BUILDS: '[{"status":"IN_PROGRESS"}]' })).toEqual([
    'android=skip',
    'ios=update',
    'ota=ios',
  ])
})

test('legacy Android builds can receive a shared OTA', () => {
  expect(plan('ios-hash', { BUILDS: '[{"status":"FINISHED"}]' })).toEqual([
    'android=update',
    'ios=update',
    'ota=all',
  ])
})

test('first release, manual selection and disabled iOS', () => {
  expect(plan('', { LAST_TAG: '' })).toEqual(['android=build', 'ios=build'])
  expect(
    plan('android-hash', { MODE: 'build', REQUESTED_PLATFORM: 'android' })
  ).toEqual(['android=build', 'ios=skip'])
  expect(plan('', { MODE: 'update', IOS: '' })).toEqual([
    'android=update',
    'ios=skip',
    'ota=android',
  ])
})

test('rejects a forced OTA without an existing release number', () => {
  const result = run('', { MODE: 'update', LAST_TAG: '' })
  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('first release')
  expect(result.stdout.toString()).toBe('')
})

test('a manual iOS release cannot silently skip both platforms', () => {
  const result = run('', { REQUESTED_PLATFORM: 'ios', IOS: '' })
  expect(result.exitCode).toBe(1)
  expect(result.stderr.toString()).toContain('iOS releases are disabled')
})

test('a manual single-platform OTA does not include the other store', () => {
  expect(plan('', { MODE: 'update', REQUESTED_PLATFORM: 'ios' })).toEqual([
    'android=skip',
    'ios=update',
    'ota=ios',
  ])
})
