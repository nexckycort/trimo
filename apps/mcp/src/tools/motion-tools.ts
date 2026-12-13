import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { AgentError } from '@trimo/agent'
import {
  buildMotionScene,
  MOTION_PRESETS,
  buildVectorScene,
  VECTOR_SHAPES,
  type GraphicShape,
  type MotionScene,
} from '@trimo/core'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { rasterizeShapes } from '../graphics/rasterize.js'
import { createVisualizerTool } from './audio-visualizer.js'
import { resolveMediaPath } from './media-tools.js'
import { apply, color, state, time, unit } from './motion-session.js'
import type { ToolDefinition } from './registry.js'

const MotionInput = Schema.Struct({
  preset: Schema.Literals(MOTION_PRESETS),
  title: Schema.String,
  subtitle: Schema.optionalKey(Schema.String),
  startUs: time,
  durationUs: time,
  accent: Schema.optionalKey(color),
  points: Schema.optionalKey(
    Schema.Array(Schema.Struct({ x: unit, y: unit })).check(
      Schema.isMaxLength(40)
    )
  ),
  samples: Schema.optionalKey(Schema.Array(unit).check(Schema.isMaxLength(64))),
  ifRevision: Schema.optionalKey(Schema.Int),
})
const VectorInput = Schema.Struct({
  startUs: time,
  durationUs: time,
  layers: Schema.Array(
    Schema.Struct({
      shape: Schema.Literals(VECTOR_SHAPES),
      color,
      frames: Schema.Array(
        Schema.Struct({
          offsetUs: time,
          x: unit,
          y: unit,
          scale: Schema.Finite,
          rotation: Schema.Finite,
          opacity: unit,
        })
      ).check(Schema.isMaxLength(40)),
    })
  ).check(Schema.isMaxLength(16)),
  ifRevision: Schema.optionalKey(Schema.Int),
})
const ImportInput = Schema.Struct({
  path: Schema.String,
  placement: Schema.optionalKey(Schema.Literals(['timeline', 'overlay'])),
  atUs: Schema.optionalKey(time),
  chroma: Schema.optionalKey(color),
  ifRevision: Schema.optionalKey(Schema.Int),
})
export const motionOps = (
  scene: MotionScene,
  paths: readonly string[],
  newId: () => string = randomUUID
): unknown[] => {
  if (paths.length !== scene.graphics.length)
    throw new Error('Missing graphic paths')
  return [
    ...scene.texts.map((layer) => ({
      op: 'add_text',
      id: newId(),
      startUs: scene.startUs,
      endUs: scene.startUs + scene.durationUs,
      ...layer,
    })),
    ...scene.graphics.flatMap((graphic, index) => {
      const id = newId()
      const { offsetUs: _, ...transform } = graphic.frames[0]!
      return [
        {
          op: 'add_overlay',
          id,
          media: { path: paths[index] },
          startUs: scene.startUs,
          inUs: 0,
          outUs: scene.durationUs,
          transform,
          volume: 0,
        },
        ...graphic.frames.map(({ offsetUs, ...frameTransform }) => ({
          op: 'set_keyframe',
          target: { kind: 'overlay', id },
          atUs: scene.startUs + offsetUs,
          transform: frameTransform,
          easing: 'linear',
        })),
      ]
    }),
  ]
}

export async function rasterizeMotionGraphic(
  shapes: readonly GraphicShape[],
  dir: string,
  name: string,
  signal?: AbortSignal
) {
  if (signal?.aborted)
    throw new AgentError('cancelled', 'Motion rendering cancelled')
  const output = join(dir, `${name}.png`)
  try {
    await writeFile(output, await rasterizeShapes(shapes))
  } catch (error) {
    throw new AgentError(
      'job_failed',
      'Vector graphic rasterization failed',
      error instanceof Error ? error.message : undefined
    )
  }
  return output
}

export const createMotionTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => [
  {
    name: 'add_motion_graphic',
    title: 'Add editable motion graphic',
    description:
      'Add titles, lower thirds, credits, telemetry, normalized route paths or a supplied audio waveform. Text and transform keyframes remain editable. Route and waveform graphics are rendered on this computer; nothing else needs to be installed.',
    input: MotionInput,
    annotations: { destructiveHint: true, openWorldHint: true },
    run: async (input, context) => {
      const options = Schema.decodeUnknownSync(MotionInput)(input)
      const current = await state(session, options.ifRevision, context)
      if (options.startUs + options.durationUs > current.project.durationUs)
        throw new AgentError(
          'bad_request',
          'Motion graphic must fit the existing timeline'
        )
      let scene: MotionScene
      try {
        scene = buildMotionScene({
          ...options,
          aspect: current.project.canvas.width / current.project.canvas.height,
        })
      } catch (error) {
        throw new AgentError(
          'bad_request',
          error instanceof Error ? error.message : 'Invalid motion scene'
        )
      }
      const dir = await mkdtemp(join(tmpdir(), 'trimo-motion-'))
      try {
        const paths = await Promise.all(
          scene.graphics.map((graphic) =>
            rasterizeMotionGraphic(
              graphic.shapes,
              dir,
              graphic.name,
              context.signal
            )
          )
        )
        return await apply(
          session,
          motionOps(scene, paths),
          current.revision,
          context
        )
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    },
  },
  {
    name: 'add_vector_scene',
    title: 'Add vector composition',
    description:
      'Compile up to 16 safe vector primitives into individually editable animated overlays. Each primitive is rasterized to a transparent PNG on this computer; nothing else needs to be installed.',
    input: VectorInput,
    annotations: { destructiveHint: true, openWorldHint: true },
    run: async (input, context) => {
      const options = Schema.decodeUnknownSync(VectorInput)(input)
      const current = await state(session, options.ifRevision, context)
      if (options.startUs + options.durationUs > current.project.durationUs)
        throw new AgentError(
          'bad_request',
          'Vector scene must fit the timeline'
        )
      let scene: MotionScene
      try {
        scene = buildVectorScene(options)
      } catch (error) {
        throw new AgentError(
          'bad_request',
          error instanceof Error ? error.message : 'Invalid vector scene'
        )
      }
      const dir = await mkdtemp(join(tmpdir(), 'trimo-vector-'))
      try {
        const rasterByShapes = new Map<string, Promise<string>>()
        const paths = await Promise.all(
          scene.graphics.map((graphic) => {
            const key = JSON.stringify(graphic.shapes)
            const known = rasterByShapes.get(key)
            if (known) return known
            const raster = rasterizeMotionGraphic(
              graphic.shapes,
              dir,
              graphic.name,
              context.signal
            )
            rasterByShapes.set(key, raster)
            return raster
          })
        )
        return await apply(
          session,
          motionOps(scene, paths),
          current.revision,
          context
        )
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    },
  },
  createVisualizerTool(session),
  {
    name: 'import_fframes_render',
    title: 'Import FFrames render',
    description:
      'Import a trusted, locally rendered FFrames video or PNG. Use overlay placement and optional chroma key for backgrounds. Never executes Rust or arbitrary commands.',
    input: ImportInput,
    annotations: { destructiveHint: true, openWorldHint: true },
    run: async (input, context) => {
      const options = Schema.decodeUnknownSync(ImportInput)(input)
      const current = await state(session, options.ifRevision, context)
      const media = await resolveMediaPath(options.path)
      if (media.kind === 'audio')
        throw new AgentError('unsupported_media', 'Expected a video or image')
      const placement = options.placement ?? 'timeline'
      const atUs = options.atUs ?? 0
      if (
        atUs > current.project.durationUs ||
        (placement === 'overlay' && atUs >= current.project.durationUs)
      )
        throw new AgentError(
          'bad_request',
          'Import position is outside the timeline'
        )
      if (options.chroma && placement !== 'overlay')
        throw new AgentError('bad_request', 'Chroma requires overlay placement')
      const ref = { path: media.path }
      const ops =
        placement === 'timeline'
          ? [{ op: 'add_media', media: [ref], atUs }]
          : [
              {
                op: 'add_overlay',
                media: ref,
                startUs: atUs,
                transform: { x: 0.5, y: 0.5, scale: 1, opacity: 1 },
                ...(options.chroma && {
                  chroma: {
                    color: options.chroma,
                    similarity: 0.25,
                    smoothness: 0.1,
                    spill: 0.1,
                  },
                }),
              },
            ]
      return apply(session, ops, current.revision, context)
    },
  },
]
