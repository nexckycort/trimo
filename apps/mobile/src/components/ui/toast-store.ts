import { AccessibilityInfo } from 'react-native'
import { create } from 'zustand'

export const useToast = create<{ current: { message: string } | null }>()(
  () => ({ current: null })
)

export const toast = (message: string) => {
  useToast.setState({ current: { message } })
  AccessibilityInfo.announceForAccessibility(message)
}
