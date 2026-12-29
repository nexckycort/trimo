type Lifecycle = {
  currentState: string | null | undefined
  addEventListener: (
    event: 'change',
    listener: (state: string) => void
  ) => {
    remove: () => void
  }
}

export const buildInForeground = async <T>(
  app: Lifecycle,
  build: () => Promise<T>
) => {
  let interrupted = false
  const active = () =>
    new Promise<void>((resolve) => {
      if (app.currentState !== 'background') return resolve()
      const listener = app.addEventListener('change', (state) => {
        if (state !== 'active') return
        listener.remove()
        resolve()
      })
    })
  await active()
  const listener = app.addEventListener('change', (state) => {
    if (state === 'background') interrupted = true
  })
  try {
    return await build()
  } catch (error) {
    if (!interrupted && app.currentState !== 'background') throw error
  } finally {
    listener.remove()
  }
  await active()
  return build()
}
