import { easeProgress } from './keyframes.ts'
import type { Easing } from './project.ts'

export const CURVE_SIZE = 24
const CURVE_INSET = 3
const CURVE_STEPS = 16

const curvePath = (easing: Easing) => {
  const span = CURVE_SIZE - CURVE_INSET * 2
  const point = (t: number, progress: number) =>
    `${CURVE_INSET + t * span} ${CURVE_INSET + (1 - progress) * span}`
  if (easing === 'hold') return `M${point(0, 0)}L${point(1, 0)}L${point(1, 1)}`
  return Array.from({ length: CURVE_STEPS + 1 }, (_, step) => {
    const t = step / CURVE_STEPS
    return `${step === 0 ? 'M' : 'L'}${point(t, easeProgress(easing, t))}`
  }).join('')
}

export const CURVES = {
  hold: curvePath('hold'),
  linear: curvePath('linear'),
  easeIn: curvePath('easeIn'),
  easeOut: curvePath('easeOut'),
  easeInOut: curvePath('easeInOut'),
} satisfies Record<Easing, string>
