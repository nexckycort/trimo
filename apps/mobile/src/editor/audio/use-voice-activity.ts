import {
  missingVoiceWindows,
  setVoiceActivity,
  speechRanges,
} from '@trimo/core'
import { useEffect } from 'react'
import { create } from 'zustand'
import { annotate, useEditor } from '../editor-store'
import { measureEnergy } from '../rough-cut/measure'

type Window = ReturnType<typeof missingVoiceWindows>[number]

const useFailures = create<{ keys: readonly string[] }>()(() => ({ keys: [] }))

const windowKey = (window: Window) =>
  `${window.assetId}|${window.fromUs}|${window.toUs}`

export const useVoiceStatus = () => {
  const failed = useFailures((state) => state.keys)
  const waiting = useEditor((state) => {
    const lost = new Set(failed)
    return missingVoiceWindows(state.history.present).some(
      (window) => !lost.has(windowKey(window))
    )
  })
  if (waiting) return 'listening'
  return failed.length > 0 ? 'failed' : 'ready'
}

export function useVoiceActivitySync() {
  const key = useEditor((state) =>
    JSON.stringify(missingVoiceWindows(state.history.present).map(windowKey))
  )
  useEffect(() => {
    if (key === '[]') return undefined
    const lost = new Set(useFailures.getState().keys)
    const { assets } = useEditor.getState().history.present
    const windows = missingVoiceWindows(
      useEditor.getState().history.present
    ).filter((window) => !lost.has(windowKey(window)))
    if (windows.length === 0) return undefined
    let cancelled = false
    void Promise.allSettled(
      windows.map(async (window) => {
        const asset = assets[window.assetId]
        if (!asset) throw new Error('Missing asset')
        const energy = await measureEnergy(asset, window.fromUs, window.toUs)
        return {
          window,
          ranges: energy === 'silent' ? [] : speechRanges(energy),
        }
      })
    ).then((results) => {
      if (cancelled) return
      const done = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : []
      )
      const failed = windows
        .filter((_, index) => results[index]?.status === 'rejected')
        .map(windowKey)
      if (failed.length > 0)
        useFailures.setState((state) => ({ keys: [...state.keys, ...failed] }))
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
    return () => {
      cancelled = true
    }
  }, [key])
}
