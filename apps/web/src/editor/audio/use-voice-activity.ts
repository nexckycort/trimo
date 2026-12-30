import { createStore, useSelector } from '@tanstack/react-store'
import {
  failedVoiceKeys,
  missingVoiceWindows,
  NO_VOICE_FAILURES,
  setVoiceActivity,
  speechRanges,
  voiceStatus,
  voiceSyncKey,
  windowKey,
  withVoiceFailures,
} from '@trimo/core'
import { useEffect } from 'react'
import { annotate, editorStore } from '../editor-store'
import { measureEnergy } from '../rough-cut/measure'

const failures = createStore(NO_VOICE_FAILURES)

export const useVoiceStatus = () => {
  const failed = useSelector(failures)
  return useSelector(editorStore, (state) =>
    voiceStatus(
      missingVoiceWindows(state.history.present),
      failedVoiceKeys(failed, state.history.present.id)
    )
  )
}

export function useVoiceActivitySync() {
  const key = useSelector(editorStore, (state) =>
    voiceSyncKey(state.history.present)
  )
  useEffect(() => {
    if (key === '') return undefined
    const project = editorStore.state.history.present
    const failed = new Set(failedVoiceKeys(failures.state, project.id))
    const windows = missingVoiceWindows(project).filter(
      (window) => !failed.has(windowKey(window))
    )
    if (windows.length === 0) return undefined
    const controller = new AbortController()
    void Promise.allSettled(
      windows.map(async (window) => {
        const asset = project.assets[window.assetId]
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
      if (
        controller.signal.aborted ||
        editorStore.state.history.present.id !== project.id
      )
        return
      const done = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : []
      )
      const lost = windows.filter(
        (_, index) => results[index]?.status === 'rejected'
      )
      if (lost.length > 0)
        failures.setState((current) =>
          withVoiceFailures(current, project, lost)
        )
      annotate((current) =>
        done.reduce(
          (next, { window, ranges }) =>
            setVoiceActivity(next, window.assetId, {
              fromUs: window.fromUs,
              toUs: window.toUs,
              ranges,
            }),
          current
        )
      )
    })
    return () => controller.abort()
  }, [key])
}
