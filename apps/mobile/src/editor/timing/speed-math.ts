export const speedToPosition = (speed: number) => Math.log10(speed)

export const positionToSpeed = (position: number) => {
  'worklet'
  return Math.round(10 ** position * 100) / 100
}

export const formatSpeed = (speed: number) => {
  'worklet'
  return `${Number(speed.toFixed(2))}×`
}

export const formatSpeedPosition = (position: number) => {
  'worklet'
  return formatSpeed(positionToSpeed(position))
}
