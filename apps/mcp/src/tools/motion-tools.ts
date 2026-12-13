import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { AgentError } from '@trimo/agent'
import {
  buildMotionScene,
  MOTION_PRESETS,
  buildVectorScene,
  VECTOR_SHAPES,
  type MotionScene,
} from '@trimo/core'
import { Schema } from 'effect'
import type { createSession } from '../bridge/session.js'
import { renderAudioVisualizer } from './audio-visualizer.js'
import {
  nextUploadStream,
  prepareMediaRequest,
  resolveMediaPath,
} from './media-tools.js'
import type { ToolContext, ToolDefinition } from './registry.js'

const execute = promisify(execFile)
const time = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const unit = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }))
const color = Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i))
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
const VisualizerInput = Schema.Struct({
  path: Schema.String,
  startUs: time,
  durationUs: time,
  sourceStartUs: Schema.optionalKey(time),
  mode: Schema.optionalKey(Schema.Literals(['spectrum', 'waveform'])),
  color: Schema.optionalKey(color),
  fps: Schema.optionalKey(Schema.Int),
  x: Schema.optionalKey(unit),
  y: Schema.optionalKey(unit),
  scale: Schema.optionalKey(Schema.Finite),
  ifRevision: Schema.optionalKey(Schema.Int),
})
const ImportInput = Schema.Struct({
  path: Schema.String,
  placement: Schema.optionalKey(Schema.Literals(['timeline', 'overlay'])),
  atUs: Schema.optionalKey(time),
  chroma: Schema.optionalKey(color),
  ifRevision: Schema.optionalKey(Schema.Int),
})
const State = Schema.Struct({
  revision: Schema.Int,
  project: Schema.NullOr(
    Schema.Struct({
      durationUs: time,
      canvas: Schema.Struct({ width: Schema.Number, height: Schema.Number }),
    })
  ),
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

export async function rasterizeMotionSvg(
  svg: string,
  dir: string,
  name: string,
  signal?: AbortSignal
) {
  const source = join(dir, `${name}.svg`),
    output = join(dir, `${name}.png`)
  await writeFile(source, svg)
  try {
    await execute(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-threads',
        '1',
        '-i',
        source,
        '-frames:v',
        '1',
        '-c:v',
        'png',
        '-pix_fmt',
        'rgba',
        '-threads',
        '1',
        '-y',
        output,
      ],
      { signal, timeout: 30_000 }
    )
  } catch (error) {
    if (signal?.aborted)
      throw new AgentError('cancelled', 'Motion rendering cancelled')
    throw new AgentError(
      'job_failed',
      'SVG rasterization needs FFmpeg with librsvg support on the MCP host',
      error instanceof Error ? error.message : undefined
    )
  }
  return output
}

const apply = async (
  session: ReturnType<typeof createSession>,
  ops: unknown[],
  revision: number,
  context: ToolContext
) => {
  const prepared = await prepareMediaRequest(
    { ops, ifRevision: revision, wait: 'media' },
    nextUploadStream
  )
  try {
    return await session.call('edit.apply', prepared.params, {
      ...context,
      uploads: prepared.uploads,
      idleMs: 60_000,
    })
  } finally {
    prepared.uploads.forEach((upload) => upload.source.destroy?.())
  }
}
const state = async (
  session: ReturnType<typeof createSession>,
  revision: number | undefined,
  context: ToolContext
) => {
  const current = Schema.decodeUnknownSync(State)(
    await session.call('state.get', { detail: 'summary' }, context)
  )
  if (!current.project)
    throw new AgentError('no_project', 'Open a project first')
  if (revision !== undefined && current.revision !== revision)
    throw new AgentError('stale_state', 'The project revision changed')
  return { ...current, project: current.project }
}

export const createMotionTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => [
  {
    name: 'add_motion_graphic',
    title: 'Add editable motion graphic',
    description:
      'Add titles, lower thirds, credits, telemetry, normalized route paths or a supplied audio waveform. Text and transform keyframes remain editable. Route and waveform need FFmpeg with librsvg on this computer.',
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
            rasterizeMotionSvg(graphic.svg, dir, graphic.name, context.signal)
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
      'Compile up to 16 safe vector primitives into individually editable animated overlays. Optional TRIMO_GRAPHICS_BIN selects the native Rust rasterizer; otherwise FFmpeg rasterizes transparent PNGs.',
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
        const binary = process.env.TRIMO_GRAPHICS_BIN
        const rasterBySvg = new Map<string, Promise<string>>()
        const paths = await Promise.all(
          scene.graphics.map((graphic, index) => {
            const cached = rasterBySvg.get(graphic.svg)
            if (cached) return cached
            const primitive = options.layers[index]!
            const raster = binary
              ? rasterizeNative(
                  binary,
                  primitive,
                  graphic.svg,
                  join(dir, `${graphic.name}.png`),
                  context.signal
                )
              : rasterizeMotionSvg(
                  graphic.svg,
                  dir,
                  graphic.name,
                  context.signal
                )
            rasterBySvg.set(graphic.svg, raster)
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
  {
    name: 'add_audio_visualizer',
    title: 'Add audio-reactive overlay',
    description:
      'Generate a synchronized spectrum or waveform from a local audio/video file using FFmpeg and import it as a muted chroma-key video overlay. Regenerate if source timing or mix changes.',
    input: VisualizerInput,
    annotations: { destructiveHint: true, openWorldHint: true },
    run: async (input, context) => {
      const options = Schema.decodeUnknownSync(VisualizerInput)(input)
      const current = await state(session, options.ifRevision, context)
      if (
        options.startUs + options.durationUs > current.project.durationUs ||
        options.durationUs < 500_000 ||
        options.durationUs > 60_000_000 ||
        (options.scale !== undefined &&
          (options.scale < 0.05 || options.scale > 4))
      )
        throw new AgentError(
          'bad_request',
          'Invalid visualizer timing or scale'
        )
      const media = await resolveMediaPath(options.path)
      if (media.kind === 'image')
        throw new AgentError(
          'unsupported_media',
          'Expected an audio or video file'
        )
      const dir = await mkdtemp(join(tmpdir(), 'trimo-audio-'))
      try {
        const path = join(dir, 'audio-visualizer.mp4')
        let chroma: string
        try {
          chroma = await renderAudioVisualizer(
            media.path,
            path,
            {
              mode: options.mode ?? 'spectrum',
              color: options.color ?? '#ffb454',
              sourceStartUs: options.sourceStartUs ?? 0,
              durationUs: options.durationUs,
              fps: options.fps ?? 30,
            },
            context.signal
          )
        } catch (error) {
          throw new AgentError(
            context.signal?.aborted ? 'cancelled' : 'job_failed',
            'Audio visualizer generation failed',
            error instanceof Error ? error.message : undefined
          )
        }
        return await apply(
          session,
          [
            {
              op: 'add_overlay',
              media: { path },
              startUs: options.startUs,
              inUs: 0,
              outUs: options.durationUs,
              volume: 0,
              transform: {
                x: options.x ?? 0.5,
                y: options.y ?? 0.78,
                scale: options.scale ?? 0.8,
                opacity: 1,
              },
              chroma: {
                color: chroma,
                similarity: 0.18,
                smoothness: 0.08,
                spill: 0.1,
              },
            },
          ],
          current.revision,
          context
        )
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    },
  },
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

const rasterizeNative = async (
  binary: string,
  primitive: { readonly shape: string; readonly color: string },
  svg: string,
  raster: string,
  signal: AbortSignal | undefined
) => {
  const options = { signal, timeout: 10_000, maxBuffer: 16_384 }
  const result = await execute(
    binary,
    ['shape', primitive.shape, primitive.color],
    options
  )
  if (result.stdout.trim() !== svg)
    throw new AgentError(
      'job_failed',
      'Rust and TypeScript vector geometry differ'
    )
  await execute(
    binary,
    ['raster', primitive.shape, primitive.color, raster],
    options
  )
  return raster
}
