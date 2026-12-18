import { createStore, useSelector } from '@tanstack/react-store'
import {
  missingVoiceWindows,
  setVoiceActivity,
  speechRanges,
} from '@trimo/core'
import { useEffect } from 'react'
import { annotate, editorStore } from '../editor-store'
import { measureEnergy } from '../rough-cut/measure'

type Window = ReturnType<typeof missingVoiceWindows>[number]

const failures = createStore<readonly string[]>([])

const windowKey = (window: Window) =>
  `${window.assetId}|${window.fromUs}|${window.toUs}`

const pendingWindows = (failed: readonly string[]) => {
  const lost = new Set(failed)
  return missingVoiceWindows(editorStore.state.history.present).filter(
    (window) => !lost.has(windowKey(window))
  )
}

export const voiceStatus = (
  windows: readonly Window[],
  failed: readonly string[]
) => {
  if (!windows.length) return 'ready'
  const lost = new Set(failed)
  return windows.some((window) => !lost.has(windowKey(window)))
    ? 'listening'
    : 'failed'
}

export const useVoiceStatus = () => {
  const failed = useSelector(failures)
  return useSelector(editorStore, (state) =>
    voiceStatus(missingVoiceWindows(state.history.present), failed)
  )
}

export function useVoiceActivitySync() {
  const key = useSelector(editorStore, (state) =>
    JSON.stringify(
      missingVoiceWindows(state.history.present).map(windowKey).sort()
    )
  )
  useEffect(() => {
    if (key === '[]') return undefined
    const failed = failures.state
    const windows = pendingWindows(failed)
    if (windows.length === 0) return undefined
    const controller = new AbortController()
    void Promise.allSettled(
      windows.map(async (window) => {
        const asset = editorStore.state.history.present.assets[window.assetId]
        if (!asset) throw new Error('Missing asset')
        const energy = await measureEnergy(
          asset,
          window.fromUs,
          window.toUs,
          controller.signal
        )
        return {
          window,
          ranges: energy === 'silent' ? [] : speechRanges(energy),
        }
      })
    ).then((results) => {
      if (controller.signal.aborted) return
      const done = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : []
      )
      const lost = windows
        .filter((_, index) => results[index]?.status === 'rejected')
        .map(windowKey)
      if (lost.length > 0) failures.setState((current) => [...current, ...lost])
      annotate((project) =>
        done.reduce(
          (current, { window, ranges }) =>
            setVoiceActivity(current, window.assetId, {
              fromUs: window.fromUs,
              toUs: window.toUs,
              ranges,
            }),
          project
        )
      )
    })
    return () => controller.abort()
  }, [key])
}
