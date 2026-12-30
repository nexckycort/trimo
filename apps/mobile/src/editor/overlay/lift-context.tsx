import { createContext, type ReactNode, use, useState } from 'react'

type LiftActions = {
  lift: (overlayId: string) => void
  drop: (overlayId: string) => void
}

const LiftedOverlayId = createContext<string | null>(null)

const Lift = createContext<LiftActions | null>(null)

export function LiftProvider({ children }: { children: ReactNode }) {
  const [overlayId, setOverlayId] = useState<string | null>(null)
  const [actions] = useState<LiftActions>(() => ({
    lift: (lifted) => setOverlayId(lifted),
    drop: (dropped) =>
      setOverlayId((current) => (current === dropped ? null : current)),
  }))
  return (
    <Lift value={actions}>
      <LiftedOverlayId value={overlayId}>{children}</LiftedOverlayId>
    </Lift>
  )
}

export const useLiftedOverlayId = () => use(LiftedOverlayId)

export function useLift() {
  const lift = use(Lift)
  if (!lift) throw new Error('useLift must be called inside the preview')
  return lift
}
