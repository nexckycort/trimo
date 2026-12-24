import {
  addKeyframe,
  addOverlay,
  applyCutout,
  type Asset,
  type BlendMode,
  createProject,
  type EffectKind,
  type EngineTimeline,
  fillClip,
  flipClip,
  insertClips,
  type Mask,
  type Project,
  requiredZoom,
  setBackground,
  setAdjustment,
  setClipAnimation,
  setClipCrop,
  setClipEffect,
  setClipEffectIntensity,
  setClipTransformAt,
  setKeyframeEasing,
  setMask,
  setOverlayBlend,
  setTransformAt,
  setTransition,
  STABILIZATION_VERSION,
  TRANSITION_KINDS,
  toEngineTimeline,
  type Stabilization,
  type Transform,
} from '@trimo/core'

export type Rgba = [number, number, number, number]

export type Pattern = {
  width: number
  height: number
  color: (u: number, v: number) => Rgba
}

export const PATTERNS: Record<string, Pattern> = {
  a: { width: 160, height: 120, color: (u, v) => [u, v, 0.2, 1] },
  b: { width: 120, height: 160, color: (u, v) => [1 - v, 0.3, u, 1] },
  c: { width: 64, height: 64, color: (u) => [0.9, 0.2 + 0.6 * u, 0.6, 1] },
  d: {
    width: 96,
    height: 48,
    color: (u, v) => [0.1, 0.8, 0.9 * v, 0.2 + 0.8 * u],
  },
  transparent: {
    width: 90,
    height: 160,
    color: (u, v) => [u, v, 0.25, 0.4],
  },
  matte: {
    width: 64,
    height: 64,
    color: (u, v) => {
      const luma = Math.min(
        1,
        Math.max(0, 1.4 - 2.4 * Math.hypot(u - 0.5, v - 0.5))
      )
      return [luma, luma, luma, 1]
    },
  },
}

export type GoldenScene = {
  name: string
  timeline: EngineTimeline
  timeUs: number
  width: number
  height: number
  stabilizations?: Record<string, Stabilization>
  masks: Record<string, Mask>
}

const WIDTH = 108
const HEIGHT = 192

export const asset = (key: string): Asset => ({
  id: key,
  uri: key,
  kind: 'image',
  durationUs: 0,
  width: PATTERNS[key]!.width,
  height: PATTERNS[key]!.height,
})

export const project = (...keys: string[]): Project => ({
  ...insertClips(
    createProject({ id: 'golden', name: 'Golden', now: 0 }),
    keys.map((key, index) => ({ clipId: `clip${index}`, asset: asset(key) })),
    0
  ),
  canvas: { width: 1080, height: 1920, fps: 30 },
  background: { kind: 'color', color: '#3366cc' },
})

const scene = (name: string, edited: Project, timeUs: number): GoldenScene => ({
  name,
  timeline: toEngineTimeline(edited),
  timeUs,
  width: WIDTH,
  height: HEIGHT,
  masks: Object.fromEntries(
    edited.clips.flatMap((clip) => (clip.mask ? [[clip.id, clip.mask]] : []))
  ),
})

const masked = (edited: Project, mask: Mask) =>
  setMask(edited, { kind: 'clip', id: 'clip0' }, mask)

const framedProject = (key: string, transform: Partial<Transform>) =>
  setClipTransformAt(project(key), 'clip0', 0, transform)

const framed = (
  name: string,
  key: string,
  transform: Partial<Transform>,
  edit: (project: Project) => Project = (edited) => edited
) =>
  scene(
    name,
    edit(setClipTransformAt(project(key), 'clip0', 0, transform)),
    1_000_000
  )

const withOverlay = (
  edited: Project,
  key: string,
  id: string,
  transform: Partial<Transform>
) => setTransformAt(addOverlay(edited, asset(key), id, 0), id, 0, transform)

const cutOut = (name: string, blend: BlendMode) =>
  scene(
    name,
    applyCutout(
      setOverlayBlend(
        withOverlay(project('a'), 'c', 'cut', { scale: 0.8, rotation: 15 }),
        'cut',
        blend
      ),
      'cut',
      asset('matte'),
      { inUs: 0, outUs: 0 }
    ),
    1_000_000
  )

const transitionScenes = () =>
  TRANSITION_KINDS.flatMap((kind) =>
    [0.3, 0.7].map((progress) => {
      const base = setTransition(project('a', 'b'), 'clip0', {
        kind,
        durationUs: 1_000_000,
      })
      const filled = fillClip(base, 'clip1', 2_500_000)
      const edited =
        kind === 'blur' || kind === 'zoomBlur'
          ? fillClip(filled, 'clip0', 0)
          : filled
      return scene(
        `transition ${kind} ${progress}`,
        edited,
        2_000_000 + progress * 1_000_000
      )
    })
  )

const DETERMINISTIC_EFFECTS: EffectKind[] = [
  'shake',
  'flash',
  'zoomPulse',
  'motionBlur',
  'vignette',
  'mirror',
]

// Times where the animated effects are well under way.
const EFFECT_TIMES_US: Partial<Record<EffectKind, number>> = {
  flash: 1_650_000,
  zoomPulse: 1_250_000,
}

const withEffect = (edited: Project, kind: EffectKind, intensity: number) =>
  setClipEffectIntensity(
    setClipEffect(edited, 'clip0', kind),
    'clip0',
    intensity
  )

const effectScenes = () => [
  ...DETERMINISTIC_EFFECTS.map((kind) =>
    scene(
      `effect ${kind}`,
      withEffect(framedProject('a', { scale: 0.8, rotation: 10 }), kind, 0.8),
      EFFECT_TIMES_US[kind] ?? 1_150_000
    )
  ),
  scene(
    'effect on a clip during a dissolve',
    withEffect(
      setTransition(project('a', 'b'), 'clip0', {
        kind: 'dissolve',
        durationUs: 1_000_000,
      }),
      'mirror',
      1
    ),
    2_400_000
  ),
]

const STABILIZED = 'proxies/golden.stab-100.json'

const stabilized = (name: string, edited: Project): GoldenScene => {
  const golden = scene(name, edited, 1_000_000)
  const correction = { tx: 0.04, ty: -0.03, rotation: 0.06, scale: 1.02 }
  golden.timeline.segments[0] = {
    ...golden.timeline.segments[0]!,
    stabilize: { uri: STABILIZED },
  }
  golden.stabilizations = {
    [STABILIZED]: {
      version: STABILIZATION_VERSION,
      zoom: requiredZoom(correction, PATTERNS.a!.width / PATTERNS.a!.height),
      timesUs: [0],
      tx: [correction.tx],
      ty: [correction.ty],
      rotation: [correction.rotation],
      scale: [correction.scale],
    },
  }
  return golden
}

const BLENDS: BlendMode[] = [
  'multiply',
  'screen',
  'overlay',
  'lighten',
  'darken',
]

const gradedOverlay = (): GoldenScene => {
  const edited = setAdjustment(
    setOverlayBlend(
      withOverlay(fillClip(project('a'), 'clip0', 0), 'd', 'grade', {
        scale: 0.9,
        opacity: 0.85,
      }),
      'grade',
      'screen'
    ),
    { kind: 'overlay', id: 'grade' },
    'brightness',
    0.8
  )
  const golden = scene(
    'graded translucent overlay with screen and a filter lane',
    edited,
    1_000_000
  )
  golden.timeline.filters.push({
    id: 'warm',
    kind: 'warm',
    intensity: 1,
    startUs: 0,
    endUs: 2_000_000,
  })
  return golden
}

const maskScenes = () => [
  scene(
    'linear mask dissolving into the color',
    masked(fillClip(project('a'), 'clip0', 0), {
      shape: 'linear',
      feather: 1,
      invert: false,
      y: 0.6,
    }),
    1_000_000
  ),
  scene(
    'moved ellipse over blur',
    masked(
      setBackground(fillClip(project('a'), 'clip0', 0), {
        kind: 'blur',
        amount: 0.5,
      }),
      {
        shape: 'circle',
        feather: 0.6,
        invert: false,
        x: 0.45,
        y: 0.4,
        width: 0.5,
        height: 0.9,
        rotation: 25,
      }
    ),
    1_000_000
  ),
  framed(
    'mirror mask on a cropped, flipped and rotated clip',
    'a',
    { x: 0.45, y: 0.55, scale: 0.9, rotation: 35 },
    (edited) =>
      masked(
        flipClip(
          setClipCrop(edited, 'clip0', {
            left: 0.2,
            top: 0.05,
            right: 0.1,
            bottom: 0.3,
          }),
          'clip0',
          'x'
        ),
        { shape: 'mirror', feather: 0.4, invert: false, x: 0.4, rotation: -50 }
      )
  ),
  scene(
    'inverted rectangle mask during a dissolve',
    masked(
      setTransition(project('a', 'b'), 'clip0', {
        kind: 'dissolve',
        durationUs: 1_000_000,
      }),
      {
        shape: 'rect',
        feather: 0.3,
        invert: true,
        width: 0.7,
        height: 0.5,
        rotation: 15,
      }
    ),
    2_400_000
  ),
  scene(
    'mask with an effect',
    withEffect(
      masked(framedProject('a', { scale: 0.9 }), {
        shape: 'circle',
        feather: 0.5,
        invert: false,
        width: 1.2,
      }),
      'mirror',
      1
    ),
    1_150_000
  ),
]

export const goldenScenes = (): GoldenScene[] => [
  scene('fit', project('a'), 1_000_000),
  scene('transparent main image', project('transparent'), 1_000_000),
  scene(
    'transparent main image over blur',
    setBackground(project('transparent'), { kind: 'blur', amount: 0.5 }),
    1_000_000
  ),
  framed(
    'transform, crop and flip',
    'a',
    { x: 0.4, y: 0.6, scale: 0.7, rotation: 30, opacity: 0.8 },
    (edited) =>
      flipClip(
        setClipCrop(edited, 'clip0', {
          left: 0.1,
          top: 0.2,
          right: 0.05,
          bottom: 0.1,
        }),
        'clip0',
        'x'
      )
  ),
  framed(
    'rotated and flipped vertically',
    'b',
    { rotation: -60, scale: 1.3 },
    (edited) => flipClip(edited, 'clip0', 'y')
  ),
  scene(
    'blur background',
    setBackground(project('a'), { kind: 'blur', amount: 0.6 }),
    1_000_000
  ),
  framed(
    'blur background behind a faded clip',
    'a',
    { scale: 0.6, opacity: 0.7, rotation: 15 },
    (edited) => setBackground(edited, { kind: 'blur', amount: 0.3 })
  ),
  scene(
    'keyframes with a curve',
    setKeyframeEasing(
      setClipTransformAt(
        setClipTransformAt(
          addKeyframe(project('a'), { kind: 'clip', id: 'clip0' }, 0),
          'clip0',
          0,
          { x: 0.3, scale: 0.5 }
        ),
        'clip0',
        2_000_000,
        { x: 0.7, scale: 1.2, rotation: 90 }
      ),
      { kind: 'clip', id: 'clip0' },
      0,
      'easeInOut'
    ),
    1_200_000
  ),
  scene(
    'clip animation',
    setClipAnimation(
      setClipAnimation(project('a'), 'clip0', 'in', {
        kind: 'zoomIn',
        durationUs: 1_000_000,
      }),
      'clip0',
      'out',
      { kind: 'spin', durationUs: 1_000_000 }
    ),
    300_000
  ),
  scene(
    'clip animation out',
    setClipAnimation(project('b'), 'clip0', 'out', {
      kind: 'slideLeft',
      durationUs: 1_000_000,
    }),
    2_400_000
  ),
  ...transitionScenes(),
  ...effectScenes(),
  ...maskScenes(),
  scene(
    'clip grade before a dissolve',
    setAdjustment(
      setTransition(project('a', 'b'), 'clip0', {
        kind: 'dissolve',
        durationUs: 1_000_000,
      }),
      { kind: 'clip', id: 'clip0' },
      'brightness',
      0.8
    ),
    2_500_000
  ),
  gradedOverlay(),
  scene(
    'overlays in order',
    withOverlay(
      withOverlay(
        withOverlay(project('a'), 'c', 'o1', {
          x: 0.35,
          y: 0.3,
          scale: 0.5,
          rotation: 20,
          opacity: 0.9,
        }),
        'd',
        'o2',
        { x: 0.6, y: 0.7, scale: 0.6, rotation: -10 }
      ),
      'b',
      'o3',
      { x: 0.45, y: 0.4, scale: 0.3, rotation: 45 }
    ),
    1_000_000
  ),
  stabilized(
    'stabilized clip with a crop and a flip',
    flipClip(
      setClipCrop(project('a'), 'clip0', {
        left: 0.1,
        top: 0.05,
        right: 0.2,
        bottom: 0,
      }),
      'clip0',
      'x'
    )
  ),
  stabilized(
    'stabilized clip over its blurred background',
    setBackground(
      setClipTransformAt(project('a'), 'clip0', 0, { scale: 0.7, rotation: 8 }),
      { kind: 'blur', amount: 0.4 }
    )
  ),
  cutOut('cut-out overlay', 'normal'),
  cutOut('cut-out overlay with multiply', 'multiply'),
  ...BLENDS.map((blend) =>
    scene(
      `blend ${blend}`,
      setOverlayBlend(
        withOverlay(fillClip(project('a'), 'clip0', 0), 'c', 'o1', {
          scale: 0.8,
          rotation: 10,
        }),
        'o1',
        blend
      ),
      1_000_000
    )
  ),
]
