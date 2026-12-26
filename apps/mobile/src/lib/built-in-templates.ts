import {
  NESTED_PHOTOS_ID,
  NESTED_VIDEOS_ID,
  nestedPhotosTemplate,
  nestedVideosTemplate,
  tunnelWhites,
  YEAR_BURST_ID,
  YEAR_END_ID,
  YEAR_TUNNEL_ID,
  yearBurstTemplate,
  yearEndTemplate,
  yearTunnelTemplate,
} from '@trimo/core'
import { strings } from '@/i18n/strings'
import { importBundled } from './bundled-media'

export const YEAR_END_COVER = require('../../assets/templates/year-end-cover.jpg')
export const NESTED_PHOTOS_COVER = require('../../assets/templates/nested-photos-cover.jpg')
export const NESTED_VIDEOS_COVER = require('../../assets/templates/nested-videos-cover.jpg')
export const YEAR_TUNNEL_COVER = require('../../assets/templates/year-tunnel-cover.jpg')
export const YEAR_BURST_COVER = require('../../assets/templates/year-burst-cover.jpg')
const BURST_SHADE = require('../../assets/templates/burst-shade.png')
const BURST_VIGNETTE = require('../../assets/templates/burst-vignette.png')
const BURST_SHADOW = require('../../assets/templates/burst-shadow.png')
const YEAR_TUNNEL_ROOM = require('../../assets/templates/year-tunnel-room.jpg')
const WHITE_WIDE = require('../../assets/templates/white-wide.png')
const WHITE_TALL = require('../../assets/templates/white-tall.png')
const WHITE_SQUARE = require('../../assets/templates/white-square.png')
const YEAR_END_POSTER = require('../../assets/templates/year-end-poster.jpg')
const NESTED_PHOTOS_POSTER = require('../../assets/templates/nested-photos-poster.jpg')
const NESTED_VIDEOS_POSTER = require('../../assets/templates/nested-videos-poster.jpg')
const FILM_DUST = require('../../assets/templates/film-dust.png')
const MUSIC = require('../../assets/templates/year-end-music.m4a')

export const loadBuiltInTemplate = (id: string) => {
  if (id === NESTED_PHOTOS_ID) return loadNestedPhotosTemplate()
  if (id === YEAR_TUNNEL_ID) return loadYearTunnelTemplate()
  if (id === YEAR_BURST_ID) return loadYearBurstTemplate()
  return id === NESTED_VIDEOS_ID
    ? loadNestedVideosTemplate()
    : loadYearEndTemplate()
}

export const loadTunnelWhites = async () => tunnelWhites(await importWhites())

const importWhites = async () => {
  const [wide, tall, square] = await Promise.all([
    importBundled(WHITE_WIDE, `${YEAR_TUNNEL_ID}-white-wide.png`),
    importBundled(WHITE_TALL, `${YEAR_TUNNEL_ID}-white-tall.png`),
    importBundled(WHITE_SQUARE, `${YEAR_TUNNEL_ID}-white-square.png`),
  ])
  return {
    wide: { uri: wide, width: 64, height: 36 },
    tall: { uri: tall, width: 36, height: 64 },
    square: { uri: square, width: 64, height: 64 },
  }
}

const loadYearTunnelTemplate = async () => {
  const [roomUri, whites] = await Promise.all([
    importBundled(YEAR_TUNNEL_ROOM, `${YEAR_TUNNEL_ID}-room.jpg`),
    importWhites(),
  ])
  return yearTunnelTemplate({
    name: strings.templates.yearTunnel.name,
    note: strings.templates.yearTunnel.note,
    room: { uri: roomUri, width: 2560, height: 1440 },
    whites,
  })
}

const loadYearBurstTemplate = async () => {
  const [sampleUri, shadeUri, vignetteUri, shadowUri] = await Promise.all([
    importBundled(YEAR_TUNNEL_ROOM, `${YEAR_BURST_ID}-sample.jpg`),
    importBundled(BURST_SHADE, `${YEAR_BURST_ID}-shade.png`),
    importBundled(BURST_VIGNETTE, `${YEAR_BURST_ID}-vignette.png`),
    importBundled(BURST_SHADOW, `${YEAR_BURST_ID}-shadow.png`),
  ])
  return yearBurstTemplate({
    name: strings.templates.yearBurst.name,
    words: strings.templates.yearBurst.words,
    sample: { uri: sampleUri, width: 2560, height: 1440 },
    shade: { uri: shadeUri, width: 480, height: 270 },
    vignette: { uri: vignetteUri, width: 480, height: 270 },
    shadow: { uri: shadowUri, width: 256, height: 144 },
  })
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
