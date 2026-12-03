import { getLocales } from 'expo-localization'
import { en } from './en'
import { es } from './es'

const device = getLocales()[0]
const spanish = device.languageCode === 'es'

export const strings = spanish ? es : en

export const locale =
  spanish || device.languageCode === 'en' ? device.languageTag : 'en-US'
