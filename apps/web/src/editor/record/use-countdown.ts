import { useEffect, useEffectEvent, useState } from 'react'

export function useCountdown(onDone: () => void) {
  const [left, setLeft] = useState<number | null>(null)
  const finish = useEffectEvent(onDone)

  useEffect(() => {
    if (left === null) return undefined
    const tick = setTimeout(() => {
      if (left > 1) {
        setLeft((current) => (current === null ? null : current - 1))
        return
      }
      setLeft(null)
      finish()
    }, 1000)
    return () => clearTimeout(tick)
  }, [left])

  return { left, begin: setLeft, cancel: () => setLeft(null) }
}
