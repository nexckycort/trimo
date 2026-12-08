import { createContext } from 'react'
import { makeMutable } from 'react-native-reanimated'

type Inset = { x: number; y: number }

export const stageInset = makeMutable<Inset>({ x: 0, y: 0 })

export const StageInsetContext = createContext<Inset>({ x: 0, y: 0 })

export const stageHitSlop = (inset: Inset) => ({
  left: inset.x,
  right: inset.x,
  top: inset.y,
  bottom: inset.y,
})
