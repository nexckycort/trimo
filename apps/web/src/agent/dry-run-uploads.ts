const DRY_RUN_DIR = 'agent-dry-run'

export const dryRunDirectory = `${DRY_RUN_DIR}/${crypto.randomUUID()}`

let stagingLock: Promise<void> | undefined

export const holdDryRunDirectory = () =>
  (stagingLock ??= new Promise<void>((resolve, reject) => {
    void navigator.locks
      .request(dryRunDirectory, () => {
        resolve()
        return new Promise<void>(() => {})
      })
      .catch(reject)
  }))

export const sweepDryRunUploads = () =>
  navigator.storage
    .getDirectory()
    .then(async (root) => {
      const staging = await root.getDirectoryHandle(DRY_RUN_DIR)
      for await (const entry of staging.values()) {
        if (entry.kind !== 'directory') {
          await staging.removeEntry(entry.name).catch(() => undefined)
          continue
        }
        await navigator.locks.request(
          `${DRY_RUN_DIR}/${entry.name}`,
          { ifAvailable: true },
          async (lock) => {
            if (lock)
              await staging
                .removeEntry(entry.name, { recursive: true })
                .catch(() => undefined)
          }
        )
      }
    })
    .catch(() => undefined)
