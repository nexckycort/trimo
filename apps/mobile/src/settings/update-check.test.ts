import { expect, test } from 'bun:test'
import { checkForUpdates } from './update-check'

const run = async (check: {
  isAvailable: boolean
  isRollBackToEmbedded: boolean
}) => {
  const calls: string[] = []
  const status = await checkForUpdates(
    {
      checkForUpdateAsync: async () => {
        calls.push('check')
        return check
      },
      fetchUpdateAsync: async () => {
        calls.push('fetch')
        return {
          isNew: check.isAvailable,
          isRollBackToEmbedded: check.isRollBackToEmbedded,
        }
      },
    },
    () => calls.push('downloading')
  )
  return { status, calls }
}

test('nothing is downloaded when the app is up to date', async () => {
  expect(
    await run({ isAvailable: false, isRollBackToEmbedded: false })
  ).toEqual({ status: 'current', calls: ['check'] })
})

test('an update or a rollback is downloaded and waits for a restart', async () => {
  const downloaded = {
    status: 'pending',
    calls: ['check', 'downloading', 'fetch'],
  }
  expect(await run({ isAvailable: true, isRollBackToEmbedded: false })).toEqual(
    downloaded
  )
  expect(await run({ isAvailable: false, isRollBackToEmbedded: true })).toEqual(
    downloaded
  )
})

const offline = async () => {
  throw new Error('offline')
}

test('a lost connection is never reported as up to date', async () => {
  await expect(
    checkForUpdates(
      { checkForUpdateAsync: offline, fetchUpdateAsync: offline },
      () => {}
    )
  ).rejects.toThrow('offline')
  await expect(
    checkForUpdates(
      {
        checkForUpdateAsync: async () => ({
          isAvailable: true,
          isRollBackToEmbedded: false,
        }),
        fetchUpdateAsync: offline,
      },
      () => {}
    )
  ).rejects.toThrow('offline')
})
