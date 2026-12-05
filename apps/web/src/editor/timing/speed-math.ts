export const SLIDER_MIN_SPEED = 0.25
export const SLIDER_MAX_SPEED = 4

export const speedToPosition = (speed: number) =>
  Math.log10(Math.min(Math.max(speed, SLIDER_MIN_SPEED), SLIDER_MAX_SPEED))

export const positionToSpeed = (position: number) =>
  Math.round(10 ** position * 100) / 100

export const formatSpeed = (speed: number) => `${Number(speed.toFixed(2))}×`
