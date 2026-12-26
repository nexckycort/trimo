import {
  EXPORT_FORMATS,
  type ExportPreference,
  LOUDNESS_TARGETS,
  SUBTITLE_FORMATS,
  WATERMARK_EDGES,
  WATERMARK_SIDES,
} from '@trimo/core'
import { Option, Schema } from 'effect'

const SavedPreference = Schema.Struct({
  shortSide: Schema.optionalKey(Schema.Finite),
  fps: Schema.optionalKey(Schema.Finite),
  codec: Schema.optionalKey(Schema.Literals(['h264', 'hevc'])),
  quality: Schema.optionalKey(
    Schema.Literals(['smaller', 'recommended', 'higher'])
  ),
  format: Schema.optionalKey(Schema.Literals(EXPORT_FORMATS)),
  audioContainer: Schema.optionalKey(Schema.Literals(['m4a', 'wav'])),
  loudness: Schema.optionalKey(Schema.Literals(LOUDNESS_TARGETS)),
  sizeLimitMegabytes: Schema.optionalKey(Schema.NullOr(Schema.Finite)),
  subtitles: Schema.optionalKey(
    Schema.Array(Schema.Literals(SUBTITLE_FORMATS))
  ),
  gifWidth: Schema.optionalKey(Schema.Finite),
  gifFps: Schema.optionalKey(Schema.Finite),
  watermark: Schema.optionalKey(Schema.Boolean),
  watermarkSide: Schema.optionalKey(Schema.Literals(WATERMARK_SIDES)),
  watermarkEdge: Schema.optionalKey(Schema.Literals(WATERMARK_EDGES)),
  outro: Schema.optionalKey(Schema.Boolean),
})

const decode = Schema.decodeUnknownOption(
  Schema.fromJsonString(SavedPreference)
)

export const NO_PREFERENCE: ExportPreference = {}

export const decodeExportPreference = (json: string): ExportPreference =>
  Option.getOrElse(decode(json), () => NO_PREFERENCE)

export const encodeExportPreference = (preference: ExportPreference) =>
  JSON.stringify(preference)
