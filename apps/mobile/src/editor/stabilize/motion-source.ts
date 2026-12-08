export const analyzesProxy = (
  sourceFrameRate: number,
  proxyMaxFrameRate: number
) => Math.round(sourceFrameRate) <= proxyMaxFrameRate
