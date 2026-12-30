import { createContext, type ReactNode, use, useState } from 'react'
import type { PickedVideo } from '@/lib/media-import'

type SetVideos = (videos: readonly PickedVideo[]) => void

const Videos = createContext<readonly PickedVideo[]>([])

const SetVideosContext = createContext<SetVideos | null>(null)

export function CompressQueueProvider({ children }: { children: ReactNode }) {
  const [videos, setVideos] = useState<readonly PickedVideo[]>([])
  return (
    <SetVideosContext value={setVideos}>
      <Videos value={videos}>{children}</Videos>
    </SetVideosContext>
  )
}

export const useCompressVideos = () => use(Videos)

export function useSetCompressVideos() {
  const setVideos = use(SetVideosContext)
  if (!setVideos)
    throw new Error('useSetCompressVideos must be called inside the app')
  return setVideos
}
