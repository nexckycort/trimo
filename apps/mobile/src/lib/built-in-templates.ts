import { YEAR_END_ID, yearEndTemplate } from '@trimo/core'
import { strings } from '@/i18n/strings'
import { importBundled } from './bundled-media'

export const YEAR_END_POSTER = require('../../assets/templates/year-end-poster-2.jpg')
const MUSIC = require('../../assets/templates/year-end-music.m4a')

export const loadYearEndTemplate = async () => {
  const [posterUri, musicUri] = await Promise.all([
    importBundled(YEAR_END_POSTER, `${YEAR_END_ID}-poster-2.jpg`),
    importBundled(MUSIC, `${YEAR_END_ID}-music-4.m4a`),
  ])
  return yearEndTemplate({
    name: strings.templates.yearEnd.name,
    words: strings.templates.yearEnd.words,
    poster: { uri: posterUri, width: 810, height: 1080 },
    musicUri,
  })
}
