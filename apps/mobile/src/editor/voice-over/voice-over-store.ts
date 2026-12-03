import { create } from 'zustand'

type VoiceOverState = { open: boolean }

export const useVoiceOver = create<VoiceOverState>()(() => ({ open: false }))

export const openVoiceOver = () => useVoiceOver.setState({ open: true })

export const closeVoiceOver = () => useVoiceOver.setState({ open: false })
