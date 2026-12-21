import { expect, test } from 'bun:test'
import {
  type Asset,
  createProject,
  defaultExportSettings,
  exportResolutions,
  insertClips,
} from '@trimo/core'
import { fallbackResolutions } from './fallback-resolutions'

const asset: Asset = {
  id: 'a',
  uri: 'file:///media/a.mp4',
  kind: 'video',
  durationUs: 2_000_000,
  width: 3840,
  height: 2160,
}

const project = insertClips(
  createProject({ id: 'p', name: 'Test', now: 0 }),
  [{ clipId: 'c', asset }],
  0
)

const settings = defaultExportSettings(project)

const resolutions = exportResolutions(project)

const at = (shortSide: number) => ({
  ...settings,
  resolution: resolutions.find(
    (resolution) => resolution.shortSide === shortSide
  )!,
})

test('a failed export offers the two resolutions right below the chosen one', () => {
  expect(
    fallbackResolutions(project, at(2160)).map(
      (resolution) => resolution.shortSide
    )
  ).toEqual([1080, 720])
})

test('the smallest resolution has nothing below it', () => {
  expect(
    fallbackResolutions(project, { ...settings, resolution: resolutions[0] })
  ).toEqual([])
})

test('an audio export has no resolution to lower', () => {
  expect(
    fallbackResolutions(project, { ...at(2160), audioOnly: true })
  ).toEqual([])
})
