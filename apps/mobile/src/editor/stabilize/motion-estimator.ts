import { Platform } from 'react-native'

export const MOTION_ESTIMATOR = Platform.OS === 'ios' ? 'vision1' : 'android3'

export const PROXY_MAX_FRAME_RATE =
  Platform.OS === 'android' ? 30 : Number.POSITIVE_INFINITY
