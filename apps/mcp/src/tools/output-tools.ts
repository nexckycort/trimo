import { stat } from 'node:fs/promises'
import { dirname, extname, resolve } from 'node:path'
import {
  AgentError,
  EDITOR_FEATURES,
  ExportReport,
  PreviewSource,
  PreviewFrameResult,
  SocialPreviewLayout,
} from '@trimo/agent'
import { Schema } from 'effect'
import { createDownload } from '../bridge/download.js'
import type { createSession } from '../bridge/session.js'
import type { ToolDefinition } from './registry.js'

const ExportInput = Schema.Struct({
  outputPath: Schema.String.check(Schema.isMinLength(1)),
  startUs: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
  ),
  endUs: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))),
  resolution: Schema.optionalKey(Schema.Literals([480, 720, 1080, 2160])),
  fps: Schema.optionalKey(
    Schema.Finite.check(
      Schema.isGreaterThanOrEqualTo(1),
      Schema.isLessThanOrEqualTo(120)
    )
  ),
  codec: Schema.optionalKey(Schema.Literals(['h264', 'hevc'])),
  quality: Schema.optionalKey(
    Schema.Literals(['smaller', 'recommended', 'higher'])
  ),
  audioOnly: Schema.optionalKey(Schema.Boolean),
  overwrite: Schema.optionalKey(Schema.Boolean),
  waitForStabilization: Schema.optionalKey(Schema.Boolean),
})
const PreviewInput = Schema.Struct({
  ...PreviewSource,
  socialLayout: Schema.optionalKey(SocialPreviewLayout),
  timeUs: Schema.optionalKey(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
  ),
  maxSize: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 64, maximum: 1920 }))
  ),
  format: Schema.optionalKey(Schema.Literals(['jpeg', 'png'])),
})
const ReverseInput = Schema.Struct({ clipId: Schema.String })
const FreezeInput = Schema.Struct({
  atUs: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  ifRevision: Schema.optionalKey(Schema.Int),
})
const ExportResult = Schema.Struct({
  name: Schema.String,
  bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  container: Schema.Literals(['mp4', 'm4a']),
  report: Schema.optionalKey(ExportReport),
  settings: Schema.Struct({
    width: Schema.Int,
    height: Schema.Int,
    fps: Schema.Finite,
    codec: Schema.String,
    quality: Schema.Literals(['smaller', 'recommended', 'higher']),
    audioOnly: Schema.Boolean,
  }),
})
export const createOutputTools = (
  session: ReturnType<typeof createSession>
): ToolDefinition[] => [
  {
    name: 'export_video',
    title: 'Export video',
    description: 'Render the current project and save the video to a file.',
    input: ExportInput,
    run: async (input, context) => {
      const settings = Schema.decodeUnknownSync(ExportInput)(input)
      const features = [
        ...(settings.resolution !== undefined ||
        settings.fps !== undefined ||
        settings.audioOnly === true
          ? [EDITOR_FEATURES.exactExport]
          : []),
        ...(settings.startUs !== undefined || settings.endUs !== undefined
          ? [EDITOR_FEATURES.rangedExport]
          : []),
      ]
      await session.ready('export.run', features)
      const outputPath = resolve(settings.outputPath)
      await requireOutputDirectory(outputPath)
      const overwrite = settings.overwrite ?? false
      if (!overwrite && (await exists(outputPath)))
        throw new AgentError(
          'file_exists',
          `Output file already exists: ${outputPath}`
        )
      if (!overwrite && (await exists(`${outputPath}.part`)))
        throw new AgentError(
          'file_exists',
          `Output part file already exists: ${outputPath}.part`
        )
      const {
        outputPath: _outputPath,
        overwrite: _overwrite,
        ...options
      } = settings
      const download = createDownload(outputPath, {
        overwrite,
        onProgress: (fraction) =>
          context.onProgress?.(0.9 + fraction * 0.1, 'Receiving export'),
      })
      const result = Schema.decodeUnknownSync(ExportResult)(
        await session.call('export.run', options, {
          ...context,
          download,
          idleMs: 60_000,
          features,
        })
      )
      const expectedExtension = result.container === 'm4a' ? '.m4a' : '.mp4'
      return {
        path: outputPath,
        bytes: result.bytes,
        container: result.container,
        settings: result.settings,
        ...(result.report && { report: result.report }),
        ...(extname(outputPath).toLowerCase() !== expectedExtension && {
          note: `The file extension does not match the ${result.container} container.`,
        }),
      }
    },
  },
  {
    name: 'preview_frame',
    title: 'Capture preview frame',
    description:
      'Capture a timeline frame or a timestamped source contact sheet using assetId.',
    input: PreviewInput,
    run: async (input, context) => {
      const options = Schema.decodeUnknownSync(PreviewInput)(input)
      const result = Schema.decodeUnknownSync(PreviewFrameResult)(
        await session.call(
          'frame.capture',
          {
            ...options,
            maxSize: options.maxSize ?? 768,
            format: options.format ?? 'jpeg',
          },
          {
            ...context,
            features: [
              ...(options.assetId !== undefined ||
              options.timesUs !== undefined ||
              options.count !== undefined
                ? [EDITOR_FEATURES.sourcePreview]
                : []),
              ...(options.socialLayout !== undefined
                ? [EDITOR_FEATURES.socialPreview]
                : []),
            ],
          }
        )
      )
      return result
    },
  },
  {
    name: 'reverse_clip',
    title: 'Reverse clip',
    description: 'Create or remove a reversed version of a video clip.',
    input: ReverseInput,
    run: (input, context) => session.call('jobs.reverse', input, context),
  },
  {
    name: 'freeze_frame',
    title: 'Freeze frame',
    description: 'Create a still clip from the frame at a timeline time.',
    input: FreezeInput,
    run: (input, context) => {
      const options = Schema.decodeUnknownSync(FreezeInput)(input)
      return session.call('jobs.freeze', options, {
        ...context,
        ...(options.ifRevision !== undefined && {
          features: [EDITOR_FEATURES.freezeRevision],
        }),
      })
    },
  },
]

const requireOutputDirectory = async (path: string) => {
  const directory = await stat(dirname(path)).catch((error: unknown) => {
    if (isMissing(error)) return null
    throw error
  })
  if (!directory?.isDirectory())
    throw new AgentError(
      'file_not_found',
      'The output directory does not exist'
    )
}

const exists = async (path: string) =>
  stat(path)
    .then(() => true)
    .catch((error: unknown) => {
      if (isMissing(error)) return false
      throw error
    })

const isMissing = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 'ENOENT'
