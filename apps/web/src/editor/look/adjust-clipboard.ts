import { createStore } from '@tanstack/react-store'
import type { Adjustments } from '@trimo/core'

export const adjustClipboard = createStore<Adjustments | null>(null)
