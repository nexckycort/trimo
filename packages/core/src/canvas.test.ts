import { describe, expect, test } from 'bun:test'
import {
  CANVAS_RATIOS,
  canvasForRatio,
  canvasRatioOf,
  setBackground,
  setCanvasRatio,
} from './canvas.ts'
import { exportResolutions } from './export.ts'
import { imageAsset, projectWith, videoAsset } from './fixtures.test-support.ts'
import { createProject } from './project.ts'

const landscape = () => projectWith(videoAsset('a', 2_000_000))

describe('canvasForRatio', () => {
  test('every preset has even sides and a long side of 1920', () => {
    const project = landscape()
    expect(
      CANVAS_RATIOS.map((ratio) => {
        const canvas = canvasForRatio(project, ratio)
        return [ratio, canvas.width, canvas.height]
      })
    ).toEqual([
      ['original', 1920, 1080],
      ['9:16', 1080, 1920],
      ['16:9', 1920, 1080],
      ['1:1', 1920, 1920],
      ['4:5', 1536, 1920],
      ['3:4', 1440, 1920],
    ])
  })

  test('the original follows the first clip and keeps the frame rate', () => {
    const project = {
      ...projectWith(imageAsset('portrait'), videoAsset('a', 1_000_000)),
      canvas: { width: 1920, height: 1920, fps: 24 },
    }

    expect(canvasForRatio(project, 'original')).toEqual({
      width: 1080,
      height: 1920,
      fps: 24,
    })
  })

  test('an empty project falls back to the default canvas', () => {
    const project = createProject({ id: 'p', name: 'Empty', now: 0 })

    expect(canvasForRatio(project, 'original')).toEqual(project.canvas)
  })
})

describe('setCanvasRatio', () => {
  test('changes the canvas without moving clips', () => {
    const project = landscape()
    const square = setCanvasRatio(project, '1:1')

    expect(square.canvas).toEqual({ width: 1920, height: 1920, fps: 30 })
    expect(square.clips).toBe(project.clips)
    expect(canvasRatioOf(square)).toBe('1:1')
  })

  test('returns the same project when the size does not change', () => {
    const project = landscape()

    expect(setCanvasRatio(project, 'original')).toBe(project)
    expect(setCanvasRatio(project, '16:9')).toBe(project)
  })

  test('prefers the original when it matches a preset', () => {
    expect(canvasRatioOf(landscape())).toBe('original')
  })

  test('a canvas that matches no preset has no ratio', () => {
    const project = {
      ...landscape(),
      canvas: { width: 1000, height: 700, fps: 30 },
    }

    expect(canvasRatioOf(project)).toBeNull()
  })

  test('export resolutions follow the canvas', () => {
    const project = setCanvasRatio(landscape(), '9:16')

    expect(
      exportResolutions(project).map((resolution) => [
        resolution.width,
        resolution.height,
      ])
    ).toEqual([
      [480, 854],
      [720, 1280],
      [1080, 1920],
    ])
  })
})

describe('setBackground', () => {
  test('defaults to black', () => {
    expect(landscape().background).toEqual({ kind: 'color', color: '#000000' })
  })

  test('switches between a color and a blur', () => {
    const blurred = setBackground(landscape(), { kind: 'blur', amount: 0.4 })
    const white = setBackground(blurred, { kind: 'color', color: '#FFFFFF' })

    expect(blurred.background).toEqual({ kind: 'blur', amount: 0.4 })
    expect(white.background).toEqual({ kind: 'color', color: '#ffffff' })
  })

  test('clamps the blur amount', () => {
    const project = setBackground(landscape(), { kind: 'blur', amount: 3 })

    expect(project.background).toEqual({ kind: 'blur', amount: 1 })
  })

  test('returns the same project when nothing changes', () => {
    const project = landscape()
    const blurred = setBackground(project, { kind: 'blur', amount: 0.5 })

    expect(setBackground(project, { kind: 'color', color: '#000000' })).toBe(
      project
    )
    expect(setBackground(blurred, { kind: 'blur', amount: 0.5 })).toBe(blurred)
  })
})
