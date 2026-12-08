import { describe, expect, test } from 'bun:test'
import {
  animatedClipTransform,
  clipAnimationWindows,
  DEFAULT_CLIP_ANIMATION_US,
  MIN_CLIP_ANIMATION_US,
  setClipAnimation,
} from './clip-animation.ts'
import { toEngineTimeline } from './engine.ts'
import { setClipFades } from './fades.ts'
import { projectWith, videoAsset } from './fixtures.test-support.ts'
import { transformAtOffset } from './keyframes.ts'
import { MAX_CLIP_ANIMATION_US, type Project } from './project.ts'
import { layoutClips, splitClip } from './timeline.ts'

const fade = { kind: 'fade' as const, durationUs: 1_000_000 }

const withClip = () => projectWith(videoAsset('a', 4_000_000))

const placed = (project: Project) => {
  const clip = layoutClips(project.clips).at(0)
  if (!clip) throw new Error('The project has no clip')
  return clip
}

const animated = (project: Project, offsetUs: number) => {
  const clip = placed(project)
  return transformAtOffset(
    { ...clip, ...animatedClipTransform(clip) },
    offsetUs
  )
}

describe('setClipAnimation', () => {
  test('sets the entrance and exit animations', () => {
    const project = setClipAnimation(
      setClipAnimation(withClip(), 'clip-a', 'in', fade),
      'clip-a',
      'out',
      { kind: 'zoomOut', durationUs: 500_000 }
    )

    expect(placed(project).animIn).toEqual(fade)
    expect(placed(project).animOut).toEqual({
      kind: 'zoomOut',
      durationUs: 500_000,
    })
  })

  test('keeps the duration within bounds', () => {
    const short = setClipAnimation(withClip(), 'clip-a', 'in', {
      kind: 'fade',
      durationUs: 1,
    })
    const long = setClipAnimation(withClip(), 'clip-a', 'in', {
      kind: 'fade',
      durationUs: 60_000_000,
    })
    const invalid = setClipAnimation(withClip(), 'clip-a', 'in', {
      kind: 'fade',
      durationUs: Number.NaN,
    })

    expect(placed(short).animIn?.durationUs).toBe(MIN_CLIP_ANIMATION_US)
    expect(placed(long).animIn?.durationUs).toBe(MAX_CLIP_ANIMATION_US)
    expect(placed(invalid).animIn?.durationUs).toBe(DEFAULT_CLIP_ANIMATION_US)
  })

  test('removes an animation', () => {
    const project = setClipAnimation(
      setClipAnimation(withClip(), 'clip-a', 'in', fade),
      'clip-a',
      'in',
      null
    )

    expect(placed(project).animIn).toBeNull()
  })

  test('returns the same project when nothing changes', () => {
    const plain = withClip()
    const project = setClipAnimation(plain, 'clip-a', 'in', fade)

    expect(setClipAnimation(project, 'clip-a', 'in', fade)).toBe(project)
    expect(setClipAnimation(plain, 'clip-a', 'out', null)).toBe(plain)
    expect(setClipAnimation(project, 'missing', 'in', null)).toBe(project)
  })
})

describe('clipAnimationWindows', () => {
  test('shrinks both animations to fit a short clip', () => {
    const project = setClipAnimation(
      setClipAnimation(withClip(), 'clip-a', 'in', {
        kind: 'fade',
        durationUs: 2_000_000,
      }),
      'clip-a',
      'out',
      { kind: 'fade', durationUs: 2_000_000 }
    )

    expect(clipAnimationWindows(placed(project), 1_000_000)).toEqual({
      inUs: 500_000,
      outUs: 500_000,
    })
  })
})

describe('animatedClipTransform', () => {
  test('leaves a clip without animations untouched', () => {
    const clip = placed(withClip())

    expect(animatedClipTransform(clip)).toEqual({
      transform: clip.transform,
      keyframes: clip.keyframes,
    })
  })

  test('fades the clip in from transparent', () => {
    const project = setClipAnimation(withClip(), 'clip-a', 'in', fade)

    expect(animated(project, 0).opacity).toBe(0)
    expect(animated(project, 500_000).opacity).toBeCloseTo(0.5)
    expect(animated(project, 1_000_000).opacity).toBe(1)
    expect(animated(project, 3_000_000)).toEqual(placed(project).transform)
  })

  test('slides the clip out in its direction', () => {
    const project = setClipAnimation(withClip(), 'clip-a', 'out', {
      kind: 'slideLeft',
      durationUs: 1_000_000,
    })

    expect(animated(project, 3_000_000).x).toBe(0.5)
    expect(animated(project, 4_000_000).x).toBeCloseTo(-0.5)
  })

  test('slides the clip in from the opposite side', () => {
    const project = setClipAnimation(withClip(), 'clip-a', 'in', {
      kind: 'slideUp',
      durationUs: 1_000_000,
    })

    expect(animated(project, 0).y).toBeCloseTo(1.5)
    expect(animated(project, 1_000_000).y).toBe(0.5)
  })

  test('zooms in by growing into place and then past it', () => {
    const zoomIn = { kind: 'zoomIn' as const, durationUs: 1_000_000 }
    const project = setClipAnimation(
      setClipAnimation(withClip(), 'clip-a', 'in', zoomIn),
      'clip-a',
      'out',
      zoomIn
    )

    expect(animated(project, 0).scale).toBeCloseTo(0.5)
    expect(animated(project, 2_000_000).scale).toBe(1)
    expect(animated(project, 4_000_000).scale).toBeCloseTo(1.5)
  })

  test('spins the clip into place', () => {
    const project = setClipAnimation(withClip(), 'clip-a', 'in', {
      kind: 'spin',
      durationUs: 1_000_000,
    })

    expect(Math.abs(animated(project, 0).rotation)).toBe(180)
    expect(animated(project, 1_000_000).rotation).toBe(0)
  })

  test('reaches the engine timeline', () => {
    const project = setClipAnimation(withClip(), 'clip-a', 'in', fade)

    const segment = toEngineTimeline(project).segments[0]

    expect(segment?.transform.opacity).toBe(0)
    expect(segment?.keyframes.at(-1)?.offsetUs).toBe(4_000_000)
  })
})

const segmentOpacity = (project: Project, offsetUs: number) => {
  const segment = toEngineTimeline(project).segments[0]
  if (!segment) throw new Error('The project has no segment')
  return transformAtOffset(segment, offsetUs).opacity
}

describe('clip fades', () => {
  test('fade the picture in from black and out to black', () => {
    const project = setClipFades(withClip(), 'clip-a', {
      fadeInUs: 2_000_000,
      fadeOutUs: 1_000_000,
    })

    expect(segmentOpacity(project, 0)).toBe(0)
    expect(segmentOpacity(project, 1_000_000)).toBeCloseTo(0.5)
    expect(segmentOpacity(project, 2_000_000)).toBe(1)
    expect(segmentOpacity(project, 3_500_000)).toBeCloseTo(0.5)
    expect(segmentOpacity(project, 4_000_000)).toBe(0)
  })

  test('combine with an entrance animation', () => {
    const project = setClipFades(
      setClipAnimation(withClip(), 'clip-a', 'in', fade),
      'clip-a',
      { fadeInUs: 2_000_000, fadeOutUs: 0 }
    )

    expect(segmentOpacity(project, 500_000)).toBeCloseTo(0.5 * 0.25)
    expect(segmentOpacity(project, 1_500_000)).toBeCloseTo(0.75)
  })
})

describe('splitClip', () => {
  test('keeps the entrance on the head and the exit on the tail', () => {
    const project = splitClip(
      setClipAnimation(
        setClipAnimation(withClip(), 'clip-a', 'in', fade),
        'clip-a',
        'out',
        fade
      ),
      2_000_000,
      'tail'
    )

    expect(project.clips.map((clip) => [clip.animIn, clip.animOut])).toEqual([
      [fade, null],
      [null, fade],
    ])
  })
})
