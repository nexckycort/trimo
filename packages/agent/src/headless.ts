import { Schema } from 'effect'
import { ExportReport } from './export-report.ts'

export const AgentExportSettings = Schema.Struct({
  resolution: Schema.optionalKey(Schema.Literals([480, 720, 1080, 2160])),
  fps: Schema.optionalKey(
    Schema.Finite.check(Schema.isBetween({ minimum: 1, maximum: 120 }))
  ),
  codec: Schema.optionalKey(Schema.Literals(['h264', 'hevc'])),
  quality: Schema.optionalKey(
    Schema.Literals(['smaller', 'recommended', 'higher'])
  ),
  audioOnly: Schema.optionalKey(Schema.Boolean),
})

export const HeadlessManifest = Schema.Struct({
  version: Schema.Literal(1),
  archive: Schema.Boolean,
  inputs: Schema.Array(
    Schema.Struct({ name: Schema.String, mime: Schema.String })
  ).check(Schema.isMinLength(1), Schema.isMaxLength(50)),
  settings: AgentExportSettings,
})

export const HeadlessEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal('complete'), report: ExportReport }),
  Schema.Struct({ type: Schema.Literal('error'), message: Schema.String }),
  Schema.Struct({
    type: Schema.Literal('progress'),
    stage: Schema.Literals(['import', 'stabilization', 'export', 'transfer']),
    fraction: Schema.Number,
  }),
])
