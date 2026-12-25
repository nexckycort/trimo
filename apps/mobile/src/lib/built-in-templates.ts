import {
  YEAR_END_FIREWORKS_ID,
  YEAR_END_ID,
  yearEndTemplate,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { importBundled } from './bundled-media'

export const YEAR_END_POSTER = require('../../assets/templates/year-end-poster.jpg')
const FIREWORKS = require('../../assets/templates/year-end-fireworks.mp4')
const MUSIC = require('../../assets/templates/year-end-music.m4a')

export const loadYearEndTemplate = async () => {
  const [posterUri, fireworksUri, musicUri] = await Promise.all([
    importBundled(YEAR_END_POSTER, `${YEAR_END_ID}-poster.jpg`),
    importBundled(FIREWORKS, `${YEAR_END_FIREWORKS_ID}.mp4`),
    importBundled(MUSIC, `${YEAR_END_ID}-music-2.m4a`),
  ])
  return yearEndTemplate({
    name: strings.templates.yearEnd.name,
    words: strings.templates.yearEnd.words,
    poster: { uri: posterUri, width: 810, height: 1080 },
    fireworksUri,
    musicUri,
  })
}
