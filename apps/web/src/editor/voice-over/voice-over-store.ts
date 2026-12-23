import { createStore, useSelector } from '@tanstack/react-store'

export type VoiceOverPhase =
  | 'closed'
  | 'ready'
  | 'preparing'
  | 'countdown'
  | 'recording'
  | 'saving'
  | 'failed'
  | 'denied'

const phaseStore = createStore<VoiceOverPhase>('closed')

export const useVoiceOverPhase = () => useSelector(phaseStore, (phase) => phase)

export const setPhase = (phase: VoiceOverPhase) =>
  phaseStore.setState(() => phase)
