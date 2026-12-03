import { useEffect, useRef, useState } from 'react'
import {
  Easing,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { motion } from './tokens'

export function usePresence(open: boolean) {
  const reduceMotion = useReducedMotion()
  const [visible, setVisible] = useState(open)
  const wasOpen = useRef(false)
  const progress = useSharedValue(0)
  if (open && !visible) setVisible(true)

  useEffect(() => {
    if (!open && !wasOpen.current) return
    wasOpen.current = open
    progress.set(
      withTiming(
        open ? 1 : 0,
        {
          duration: open ? motion.enterMs : motion.exitMs,
          easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.quad),
        },
        (finished) => {
          if (finished && !open) scheduleOnRN(setVisible, false)
        }
      )
    )
  }, [open, progress])

  return { mounted: open || visible, progress, reduceMotion }
}

export type Presence = ReturnType<typeof usePresence>
