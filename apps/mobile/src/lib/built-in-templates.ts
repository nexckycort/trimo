import {
  NESTED_PHOTOS_ID,
  NESTED_VIDEOS_ID,
  nestedPhotosTemplate,
  nestedVideosTemplate,
  YEAR_END_ID,
  yearEndTemplate,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { importBundled } from './bundled-media'

export const YEAR_END_COVER = require('../../assets/templates/year-end-cover.jpg')
export const NESTED_PHOTOS_COVER = require('../../assets/templates/nested-photos-cover.jpg')
export const NESTED_VIDEOS_COVER = require('../../assets/templates/nested-videos-cover.jpg')
const YEAR_END_POSTER = require('../../assets/templates/year-end-poster.jpg')
const NESTED_PHOTOS_POSTER = require('../../assets/templates/nested-photos-poster.jpg')
const NESTED_VIDEOS_POSTER = require('../../assets/templates/nested-videos-poster.jpg')
const FILM_DUST = require('../../assets/templates/film-dust.png')
const MUSIC = require('../../assets/templates/year-end-music.m4a')

export const loadBuiltInTemplate = (id: string) => {
  if (id === NESTED_PHOTOS_ID) return loadNestedPhotosTemplate()
  return id === NESTED_VIDEOS_ID
    ? loadNestedVideosTemplate()
    : loadYearEndTemplate()
}

const loadNestedVideosTemplate = async () => {
  const [posterUri, dustUri] = await Promise.all([
    importBundled(NESTED_VIDEOS_POSTER, `${NESTED_VIDEOS_ID}-poster.jpg`),
    importBundled(FILM_DUST, `${NESTED_VIDEOS_ID}-dust.png`),
  ])
  return nestedVideosTemplate({
    name: strings.templates.nestedVideos.name,
    poster: { uri: posterUri, width: 1280, height: 720 },
    dust: { uri: dustUri, width: 1280, height: 720 },
  })
}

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
