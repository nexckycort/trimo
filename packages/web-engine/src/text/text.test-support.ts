import type { EngineText } from '@trimo/core'

export const engineText = (
  id: string,
  overrides: Partial<EngineText>
): EngineText => ({
  id,
  text: 'Trimo',
  startUs: 0,
  endUs: 4_000_000,
  x: 0.5,
  y: 0.5,
  size: 0.05,
  color: '#ffffff',
  background: false,
  keyframes: [],
  font: 'system',
  align: 'center',
  stroke: null,
  shadow: false,
  animIn: { kind: 'none', durationUs: 400_000 },
  animOut: { kind: 'none', durationUs: 400_000 },
  animLoop: { kind: 'none', speed: 1 },
  spans: [],
  ...overrides,
})
