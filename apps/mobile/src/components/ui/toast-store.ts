import { AccessibilityInfo } from 'react-native'
import { create } from 'zustand'

export const useToast = create<{ current: { message: string } | null }>()(
  () => ({ current: null })
)

export const toast = (message: string) => {
  const current = { message }
  useToast.setState({ current })
  AccessibilityInfo.announceForAccessibility(message)
  void AccessibilityInfo.getRecommendedTimeoutMillis(TOAST_MS).then(
    (readingMs) =>
      setTimeout(
        () => {
          if (useToast.getState().current === current)
            useToast.setState({ current: null })
        },
        Math.max(TOAST_MS, readingMs)
      )
  )
}

const TOAST_MS = 2500
