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
import { create } from 'zustand'
import { annotate, useEditor } from '../editor-store'
import { measureEnergy } from '../rough-cut/measure'

const useFailures = create(() => NO_VOICE_FAILURES)

export const useVoiceStatus = () => {
  const failures = useFailures()
  return useEditor((state) =>
    voiceStatus(
      missingVoiceWindows(state.history.present),
      failedVoiceKeys(failures, state.history.present.id)
    )
  )
}

export function useVoiceActivitySync() {
  const key = useEditor((state) => voiceSyncKey(state.history.present))
  useEffect(() => {
    if (key === '') return undefined
    const project = useEditor.getState().history.present
    const lost = new Set(failedVoiceKeys(useFailures.getState(), project.id))
    const windows = missingVoiceWindows(project).filter(
      (window) => !lost.has(windowKey(window))
    )
    if (windows.length === 0) return undefined
    let cancelled = false
    void Promise.allSettled(
      windows.map(async (window) => {
        const asset = project.assets[window.assetId]
        if (!asset) throw new Error('Missing asset')
        const energy = await measureEnergy(asset, window.fromUs, window.toUs)
        return {
          window,
          ranges: energy === 'silent' ? [] : speechRanges(energy),
        }
      })
    ).then((results) => {
      if (cancelled || useEditor.getState().history.present.id !== project.id)
        return
      const done = results.flatMap((result) =>
        result.status === 'fulfilled' ? [result.value] : []
      )
      const failed = windows.filter(
        (_, index) => results[index]?.status === 'rejected'
      )
      if (failed.length > 0)
        useFailures.setState(
          (failures) => withVoiceFailures(failures, project, failed),
          true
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
    return () => {
      cancelled = true
    }
  }, [key])
}
