import type { Asset } from '@trimo/core'
import { useEffect } from 'react'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { useProxies } from '@/editor/proxy-store'
import { thumbnailJobs } from '@/lib/job-queue'

export const FILM_FRAMES = 10
const FRAME_SIZE = 160
const NO_FRAMES: string[] = []

const useStrips = create<Record<string, string[]>>()(() => ({}))

const requested = new Set<string>()

export const useFilmstrip = (asset: Asset) => {
  const frames = useStrips((strips) => strips[asset.id])

  useEffect(() => {
    if (requested.has(asset.id)) return
    requested.add(asset.id)
    const timesUs = Array.from({ length: FILM_FRAMES }, (_, index) =>
      Math.round((asset.durationUs * (index + 0.5)) / FILM_FRAMES)
    )
    void thumbnailJobs
      .run('user', () =>
        TrimoEngine.generateThumbnails(
          useProxies.getState().uris[asset.id] ?? asset.uri,
          timesUs,
          FRAME_SIZE
        )
      )
      .then((uris) => useStrips.setState({ [asset.id]: uris }))
      .catch(() => requested.delete(asset.id))
  }, [asset])

  return frames ?? NO_FRAMES
}
