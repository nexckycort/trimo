import { useEffect } from 'react'
import { TrimoEngine } from 'trimo-engine'
import { create } from 'zustand'
import { thumbnailJobs } from '@/lib/job-queue'

export const COVER_SIZE = 320
export const HERO_COVER_SIZE = 720

const useCovers = create<Record<string, string | null>>()(() => ({}))

const requested = new Set<string>()

export const useCover = (assetUri: string, timeUs: number, size: number) => {
  const key = `${assetUri}@${timeUs}@${size}`
  const cover = useCovers((covers) => covers[key])

  useEffect(() => {
    if (requested.has(key)) return
    requested.add(key)
    void thumbnailJobs
      .run('detail', () =>
        TrimoEngine.generateThumbnails(assetUri, [timeUs], size)
      )
      .then((uris) => uris[0] ?? null)
      .catch(() => null)
      .then((uri) => {
        if (!uri) requested.delete(key)
        useCovers.setState({ [key]: uri })
      })
  }, [key, assetUri, timeUs, size])

  return cover
}
