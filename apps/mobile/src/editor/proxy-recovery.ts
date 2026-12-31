import { errorSummary, rootCause } from '@/lib/error-causes'
import { MissingPickerSource } from './picker-access'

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
  build: () => Promise<T>,
  uri = ''
) => {
  const active = () =>
    new Promise<void>((resolve) => {
      if (app.currentState !== 'background' && app.currentState !== 'inactive')
        return resolve()
      const listener = app.addEventListener('change', (state) => {
        if (state !== 'active') return
        listener.remove()
        resolve()
      })
    })
  const attempt = async (index: number): Promise<T> => {
    await active()
    let interrupted = false
    const listener = app.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') interrupted = true
    })
    try {
      return await build()
    } catch (error) {
      const cause = rootCause(error) ?? errorSummary(error)
      const revoked =
        cause === 'Operation Interrupted' || cause === 'Operación interrumpida'
      const photos = uri.startsWith('ph://') && cause === 'unsupported URL'
      if (photos && index > 0) throw new MissingPickerSource(uri)
      const suspended =
        app.currentState === 'inactive' || app.currentState === 'background'
      if (
        index >= 2 ||
        (!interrupted && !suspended && !revoked && !(photos && index === 0))
      )
        throw error
    } finally {
      listener.remove()
    }
    if (app.currentState === 'active')
      await new Promise((resolve) =>
        setTimeout(resolve, index === 0 ? 250 : 750)
      )
    return attempt(index + 1)
  }
  return attempt(0)
}

export const invalidProxySamples = (error: unknown) => {
  const cause = rootCause(error)
  return cause === 'Invalid Nal units' || cause === 'Invalid sample cursor'
}

export const warmupFailures = () => {
  const failures = new Map<string, string>()
  return {
    remember(id: string, identity: string, error: unknown) {
      if (invalidProxySamples(error)) failures.set(id, identity)
    },
    matches: (id: string, identity: string) => failures.get(id) === identity,
    forget: (id: string) => failures.delete(id),
  }
}

export const decoderRevoked = (message: string) =>
  message.includes('type=VideoDecoder') &&
  (message.includes('Released by resource manager') ||
    message.includes('android.media.MediaCodec.native_start'))
