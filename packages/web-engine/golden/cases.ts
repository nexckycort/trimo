import {
  addOverlay,
  type EngineText,
  type EngineTimeline,
  setOverlayBlend,
  setTransformAt,
  setTransition,
  TEXT_TEMPLATES,
  toEngineTimeline,
} from '@trimo/core'
import { asset, project } from '../src/compose/golden/scenes.ts'
import { engineText } from '../src/text/text.test-support.ts'

export type GoldenCase = {
  width: number
  height: number
  project: { width: number; height: number }
  timeUs: number
  texts: EngineText[]
  scene?: Pick<EngineTimeline, 'segments' | 'overlays' | 'filters'>
}

const portrait = {
  width: 540,
  height: 960,
  project: { width: 1080, height: 1920 },
}

const blendedTransition = () => {
  const timeline = toEngineTimeline(
    setOverlayBlend(
      setTransformAt(
        addOverlay(
          setTransition(project('a', 'b'), 'clip0', {
            kind: 'dissolve',
            durationUs: 1_000_000,
          }),
          asset('c'),
          'multiplied',
          1_000_000
        ),
        'multiplied',
        1_000_000,
        { scale: 0.8, rotation: 10 }
      ),
      'multiplied',
      'multiply'
    )
  )
  return {
    segments: timeline.segments,
    overlays: timeline.overlays,
    filters: [
      {
        id: 'warm',
        kind: 'warm',
        intensity: 1,
        startUs: 0,
        endUs: 6_000_000,
      },
    ],
  } satisfies GoldenCase['scene']
}

const PARAGRAPH = 'El veloz murciélago hindú comía feliz cardillo y kiwi'

export const GOLDEN_CASES: Record<string, GoldenCase> = {
  templates: {
    ...portrait,
    timeUs: 2_000_000,
    texts: TEXT_TEMPLATES.map((template, index) =>
      engineText(template.id, {
        text: `${template.id} Ñandú`,
        y: 0.06 + index * 0.08,
        size: 0.045,
        font: template.font,
        color: template.color,
        background: template.background,
        stroke: template.stroke,
        shadow: template.shadow,
        align: template.align,
      })
    ),
  },
  wrapping: {
    ...portrait,
    timeUs: 1_000_000,
    texts: [
      engineText('left', {
        text: PARAGRAPH,
        align: 'left',
        y: 0.15,
        background: true,
      }),
      engineText('center', { text: PARAGRAPH, y: 0.4, font: 'Poppins-Bold' }),
      engineText('right', {
        text: PARAGRAPH,
        align: 'right',
        y: 0.65,
        font: 'Lobster-Regular',
      }),
      engineText('breaks', {
        text: 'Uno\n\nTres líneas',
        y: 0.88,
        size: 0.035,
        background: true,
      }),
    ],
  },
  effects: {
    ...portrait,
    timeUs: 1_000_000,
    texts: [
      engineText('stroke', {
        text: 'Contorno',
        y: 0.15,
        size: 0.08,
        font: 'Anton-Regular',
        stroke: { color: '#ff2bd6', width: 0.3 },
      }),
      engineText('shadow', {
        text: 'Sombra',
        y: 0.35,
        size: 0.08,
        font: 'BebasNeue-Regular',
        shadow: true,
      }),
      engineText('all', {
        text: 'Todo junto',
        y: 0.55,
        size: 0.07,
        font: 'PermanentMarker-Regular',
        color: '#ffd60a',
        stroke: { color: '#000000', width: 0.16 },
        shadow: true,
        background: true,
      }),
      engineText('turned', {
        text: 'Girado',
        y: 0.78,
        size: 0.07,
        font: 'AbrilFatface-Regular',
        rotation: -20,
        background: true,
      }),
      engineText('turned-back', {
        text: 'ok',
        x: 0.85,
        y: 0.92,
        size: 0.05,
        rotation: 135,
        stroke: { color: '#3a0ca3', width: 0.2 },
      }),
    ],
  },
  spans: {
    ...portrait,
    timeUs: 1_000_000,
    texts: [
      engineText('colors', {
        text: 'Cada palabra su color',
        y: 0.2,
        size: 0.06,
        font: 'Poppins-Bold',
        stroke: { color: '#000000', width: 0.12 },
        spans: [
          { start: 0, end: 4, color: '#ff453a' },
          { start: 5, end: 12, color: '#30d158' },
          { start: 13, end: 16, color: '#0a84ff' },
        ],
      }),
      engineText('sizes', {
        text: 'grande y chica',
        y: 0.45,
        size: 0.06,
        spans: [
          { start: 0, end: 6, sizeScale: 2, color: '#ffd60a' },
          { start: 9, end: 14, sizeScale: 0.5 },
        ],
      }),
      engineText('fonts', {
        text: 'mezcla de fuentes en una línea larga',
        y: 0.72,
        size: 0.055,
        background: true,
        spans: [
          { start: 0, end: 6, font: 'Pacifico-Regular' },
          { start: 10, end: 17, font: 'SpaceMono-Bold', color: '#ff9f0a' },
          { start: 24, end: 36, font: 'Anton-Regular', sizeScale: 1.4 },
        ],
      }),
    ],
  },
  animation: {
    ...portrait,
    timeUs: 1_200_000,
    texts: [
      engineText('pop', {
        text: 'Pop',
        y: 0.12,
        size: 0.07,
        startUs: 1_000_000,
        animIn: { kind: 'pop', durationUs: 400_000 },
      }),
      engineText('slide', {
        text: 'Sube',
        y: 0.28,
        size: 0.07,
        startUs: 1_080_000,
        animIn: { kind: 'slideUp', durationUs: 400_000 },
      }),
      engineText('typewriter', {
        text: 'Máquina de escribir en dos líneas',
        y: 0.48,
        size: 0.06,
        background: true,
        font: 'SpaceMono-Bold',
        startUs: 600_000,
        animIn: { kind: 'typewriter', durationUs: 1_200_000 },
      }),
      engineText('bounce', {
        text: 'Rebota',
        y: 0.68,
        size: 0.07,
        startUs: 840_000,
        animIn: { kind: 'bounce', durationUs: 600_000 },
      }),
      engineText('fade', {
        text: 'Se va',
        y: 0.82,
        size: 0.06,
        endUs: 1_400_000,
        animOut: { kind: 'fade', durationUs: 400_000 },
      }),
      engineText('keyframed', {
        text: 'Ruta',
        size: 0.05,
        keyframes: [
          { offsetUs: 0, x: 0.2, y: 0.9, size: 0.04, easing: 'linear' },
          {
            offsetUs: 2_400_000,
            x: 0.8,
            y: 0.95,
            size: 0.08,
            easing: 'linear',
          },
        ],
      }),
    ],
  },
  motion: {
    ...portrait,
    timeUs: 750_000,
    texts: [
      engineText('blur', {
        text: 'Desenfoque',
        y: 0.12,
        size: 0.06,
        background: true,
        animIn: { kind: 'blur', durationUs: 2_000_000 },
      }),
      engineText('glow', {
        text: 'Brillo',
        y: 0.28,
        size: 0.08,
        color: '#ff2bd6',
        animLoop: { kind: 'glow', speed: 1 },
      }),
      engineText('dark glow', {
        text: 'Oscuro',
        y: 0.42,
        size: 0.08,
        color: '#101010',
        animLoop: { kind: 'glow', speed: 1 },
      }),
      engineText('wave', {
        text: 'Ondulando palabras',
        y: 0.56,
        size: 0.06,
        background: true,
        animLoop: { kind: 'wave', speed: 1 },
      }),
      engineText('cursor', {
        text: 'Escribiendo\nen dos lineas',
        y: 0.72,
        animIn: {
          kind: 'typewriter',
          durationUs: 1_200_000,
          cursor: true,
        },
        background: true,
      }),
      engineText('words', {
        text: 'una palabra cada vez',
        y: 0.88,
        animIn: { kind: 'words', durationUs: 1_300_000 },
      }),
    ],
  },
  fallback: {
    ...portrait,
    timeUs: 1_000_000,
    texts: [
      engineText('missing', {
        text: 'Fuente que no existe',
        y: 0.4,
        font: 'Nope-Regular',
        background: true,
      }),
      engineText('system', {
        text: 'Fuente del sistema',
        y: 0.6,
        background: true,
      }),
    ],
  },
  letterbox: {
    width: 640,
    height: 480,
    project: { width: 1920, height: 1080 },
    timeUs: 1_000_000,
    texts: [
      engineText('corner', {
        text: 'Esquina',
        x: 0.1,
        y: 0.1,
        size: 0.08,
        background: true,
      }),
      engineText('caption', {
        text: 'Subtítulo de prueba',
        y: 0.85,
        size: 0.06,
        background: true,
        font: 'Poppins-Bold',
      }),
    ],
  },
  composed: {
    ...portrait,
    timeUs: 2_500_000,
    scene: blendedTransition(),
    texts: [
      engineText('boxed', {
        text: 'Encima de todo',
        y: 0.5,
        size: 0.06,
        background: true,
        font: 'Poppins-Bold',
      }),
      engineText('stroked', {
        text: 'Sin filtro',
        y: 0.35,
        size: 0.08,
        font: 'Anton-Regular',
        color: '#ffd60a',
        stroke: { color: '#000000', width: 0.2 },
      }),
    ],
  },
}
