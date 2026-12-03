import type { Asset } from '@trimo/core'
import { createContext, type ReactNode, use, useEffect, useState } from 'react'
import { AppState, BackHandler } from 'react-native'
import { useStore } from 'zustand'
import { finishRecording } from './record-video'
import {
  createRecorder,
  type Recorder,
  type RecorderState,
} from './recorder-store'

const RecorderContext = createContext<Recorder | null>(null)

export function RecorderProvider({
  onRecorded,
  children,
}: {
  onRecorded: (asset: Asset) => void
  children: ReactNode
}) {
  const [recorder] = useState(() => createRecorder(onRecorded))
  const actions = recorder.actions

  useEffect(() => {
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'background') actions.interrupt()
    })
    const back = BackHandler.addEventListener('hardwareBackPress', () =>
      actions.handleBack()
    )
    return () => {
      appState.remove()
      back.remove()
      actions.dispose()
      finishRecording(null)
    }
  }, [actions])

  return <RecorderContext value={recorder}>{children}</RecorderContext>
}

function useRecorderContext() {
  const recorder = use(RecorderContext)
  if (!recorder)
    throw new Error('Recorder parts must be rendered inside RecorderProvider')
  return recorder
}

export const useRecorder = <T,>(selector: (state: RecorderState) => T) =>
  useStore(useRecorderContext().store, selector)

export const useRecorderActions = () => useRecorderContext().actions

export const useRecorderCamera = () => useRecorderContext().camera

export const useElapsed = () => useRecorderContext().elapsed
