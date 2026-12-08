import { Platform } from 'react-native'

export const MOTION_ESTIMATOR = Platform.OS === 'ios' ? 'vision1' : 'android1'
