export type CameraProblem = 'denied' | 'missing' | 'busy'

export const cameraProblem = (error: unknown): CameraProblem => {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'missing'
  return 'busy'
}

export const nextCamera = (
  cameras: readonly { deviceId: string }[],
  current: string
) => {
  if (cameras.length < 2) return null
  const index = cameras.findIndex((camera) => camera.deviceId === current)
  return cameras[(index + 1) % cameras.length]?.deviceId ?? null
}
