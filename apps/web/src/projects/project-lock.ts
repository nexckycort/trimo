const projectLock = (id: string) => `trimo-project-${id}`

const cleanups = new Map<string, Promise<void>>()

export const afterProjectClose = (id: string, run: () => Promise<void>) => {
  const cleanup = navigator.locks.request(projectLock(id), run)
  cleanups.set(id, cleanup)
  return cleanup.finally(() => {
    if (cleanups.get(id) === cleanup) cleanups.delete(id)
  })
}

export const waitForProjectCleanup = (id: string) => cleanups.get(id)

export const holdProject = (id: string) =>
  new Promise<(() => void) | null>((resolve) => {
    void navigator.locks.request(
      projectLock(id),
      { ifAvailable: true },
      (lock) =>
        lock
          ? new Promise<void>((release) => resolve(() => release()))
          : resolve(null)
    )
  })

export const anyProjectOpen = async () =>
  ((await navigator.locks.query()).held ?? []).some((lock) =>
    lock.name?.startsWith('trimo-project-')
  )

export const whileHolding = async <T>(id: string, run: () => Promise<T>) => {
  const release = await holdProject(id)
  if (!release) return 'OpenElsewhere' as const
  return run().finally(release)
}
