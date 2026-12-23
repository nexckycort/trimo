export const holdProject = (id: string) =>
  new Promise<(() => void) | null>((resolve) => {
    void navigator.locks.request(
      `trimo-project-${id}`,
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
