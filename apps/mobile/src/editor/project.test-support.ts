import { createProject, insertClips, type Asset } from '@trimo/core'

export const projectWithClip = (overrides: Partial<Asset> = {}) =>
  insertClips(
    createProject({ id: 'p1', name: 'Test', now: 0 }),
    [
      {
        clipId: 'clip-1',
        asset: {
          id: 'a1',
          uri: 'file:///media/a1.mp4',
          kind: 'video',
          durationUs: 5_000_000,
          width: 1080,
          height: 1920,
          ...overrides,
        },
      },
    ],
    0
  )
