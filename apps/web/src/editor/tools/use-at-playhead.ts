import { useSyncExternalStore } from 'react'
import { onPlayhead, playheadUs } from '../playback'

export const useAtPlayhead = <T extends string | number | boolean | null>(
  read: (timeUs: number) => T
) => useSyncExternalStore(onPlayhead, () => read(playheadUs()))
