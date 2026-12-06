export const speedToPosition = (speed: number) => Math.log10(speed)

export const positionToSpeed = (position: number) =>
  Math.round(10 ** position * 100) / 100

export const formatSpeed = (speed: number) => `${Number(speed.toFixed(2))}×`

export const formatSpeedPosition = (position: number) =>
  formatSpeed(positionToSpeed(position))
