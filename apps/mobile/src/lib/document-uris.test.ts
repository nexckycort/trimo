import { describe, expect, test } from 'bun:test'
import { rebaseDocumentUris } from './document-uris'

const before =
  'file:///var/mobile/Containers/Data/Application/0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9/Documents/'
const after =
  'file:///var/mobile/Containers/Data/Application/F9E8D7C6-B5A4-9382-7160-F5E4D3C2B1A0/Documents/'

describe('rebaseDocumentUris', () => {
  test('moves every media URI of an old app container into the current one', () => {
    const json = JSON.stringify({
      assets: {
        image: { uri: `${before}media/image.jpg` },
        video: { uri: `${before}media/video.mov` },
      },
      luts: { warm: { uri: `${before}luts/warm.cube` } },
    })

    expect(JSON.parse(rebaseDocumentUris(json, after))).toEqual({
      assets: {
        image: { uri: `${after}media/image.jpg` },
        video: { uri: `${after}media/video.mov` },
      },
      luts: { warm: { uri: `${after}luts/warm.cube` } },
    })
  })

  test('rebases a /private/var container and a simulator container', () => {
    const simulator =
      'file:///Users/me/Library/Developer/CoreSimulator/Devices/11111111-2222-3333-4444-555555555555/data/Containers/Data/Application/0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9/Documents/media/a.png'
    const privateVar = `file:///private/var/mobile/Containers/Data/Application/0A1B2C3D-4E5F-6071-8293-A4B5C6D7E8F9/Documents/media/b.png`

    expect(
      rebaseDocumentUris(`["${simulator}","${privateVar}"]`, after.slice(0, -1))
    ).toBe(`["${after}media/a.png","${after}media/b.png"]`)
  })

  test('leaves URIs already in the current container as they are', () => {
    const json = `{"uri":"${after}media/a.png"}`

    expect(rebaseDocumentUris(json, after)).toBe(json)
  })

  test('leaves Android and relative URIs alone', () => {
    const json =
      '["file:///data/user/0/com.vornway.trimo/files/media/a.png","media/b.png"]'

    expect(
      rebaseDocumentUris(json, 'file:///data/user/0/com.vornway.trimo/files/')
    ).toBe(json)
  })
})
