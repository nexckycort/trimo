import {
  NESTED_PHOTOS_ID,
  nestedPhotosTemplate,
  YEAR_END_ID,
  yearEndTemplate,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { importBundled } from './bundled-media'

export const YEAR_END_COVER = require('../../assets/templates/year-end-cover.jpg')
export const NESTED_PHOTOS_COVER = require('../../assets/templates/nested-photos-cover.jpg')
const YEAR_END_POSTER = require('../../assets/templates/year-end-poster.jpg')
const NESTED_PHOTOS_POSTER = require('../../assets/templates/nested-photos-poster.jpg')
const MUSIC = require('../../assets/templates/year-end-music.m4a')

export const loadBuiltInTemplate = (id: string) =>
  id === NESTED_PHOTOS_ID ? loadNestedPhotosTemplate() : loadYearEndTemplate()

const loadNestedPhotosTemplate = async () =>
  nestedPhotosTemplate({
    name: strings.templates.nestedPhotos.name,
    words: strings.templates.nestedPhotos.words,
    poster: {
      uri: await importBundled(
        NESTED_PHOTOS_POSTER,
        `${NESTED_PHOTOS_ID}-poster.jpg`
      ),
      width: 1440,
      height: 1080,
    },
  })

const loadYearEndTemplate = async () => {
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
