import { Schema } from 'effect'
import { AgentAccess } from './access.ts'

const Id = Schema.String
const Stream = Schema.Number
const ByeReason = Schema.Literals([
  'user',
  'unload',
  'replaced',
  'shutdown',
  'version',
])

export const PROTOCOL_VERSION = 1
export const EDITOR_FEATURES = {
  dryRun: 'edit.dryRun',
  freezeRevision: 'jobs.freeze.ifRevision',
  sourcePreview: 'frame.capture.source',
  socialPreview: 'frame.capture.socialLayout',
  exactExport: 'export.exactSettings',
  rangedExport: 'export.range',
  exactFrame: 'frame.capture.exact',
} as const

export const Hello = Schema.Struct({
  type: Schema.Literal('hello'),
  v: Schema.Number,
  token: Schema.String,
  commands: Schema.Array(Schema.String),
  features: Schema.optionalKey(Schema.Array(Schema.String)),
  access: Schema.optionalKey(AgentAccess),
  app: Schema.optional(
    Schema.Struct({ name: Schema.String, tabId: Schema.String })
  ),
})
export const EditorMessage = Schema.Union([
  Hello,
  Schema.Struct({
    type: Schema.Literal('access.changed'),
    access: AgentAccess,
  }),
  Schema.Struct({
    type: Schema.Literal('response'),
    id: Id,
    ok: Schema.Boolean,
    result: Schema.optional(Schema.Unknown),
    error: Schema.optional(
      Schema.Struct({
        code: Schema.String,
        message: Schema.String,
        hint: Schema.optional(Schema.String),
      })
    ),
  }),
  Schema.Struct({
    type: Schema.Literal('progress'),
    id: Id,
    progress: Schema.Number,
    message: Schema.optional(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal('stream.open'),
    id: Id,
    stream: Stream,
    name: Schema.String,
    mime: Schema.String,
    size: Schema.Number,
  }),
  Schema.Struct({
    type: Schema.Literal('stream.ack'),
    stream: Stream,
    bytes: Schema.Number,
  }),
  Schema.Struct({ type: Schema.Literal('stream.end'), stream: Stream }),
  Schema.Struct({
    type: Schema.Literal('stream.abort'),
    stream: Stream,
    message: Schema.String,
  }),
  Schema.Struct({ type: Schema.Literal('bye'), reason: ByeReason }),
])
export const ServerMessage = Schema.Union([
  Schema.Struct({
    type: Schema.Literal('welcome'),
    v: Schema.Number,
    server: Schema.Struct({ name: Schema.String, version: Schema.String }),
  }),
  Schema.Struct({
    type: Schema.Literal('request'),
    id: Id,
    command: Schema.String,
    params: Schema.Unknown,
  }),
  Schema.Struct({ type: Schema.Literal('cancel'), id: Id }),
  Schema.Struct({
    type: Schema.Literal('stream.ack'),
    stream: Stream,
    bytes: Schema.Number,
  }),
  Schema.Struct({ type: Schema.Literal('stream.end'), stream: Stream }),
  Schema.Struct({
    type: Schema.Literal('stream.abort'),
    stream: Stream,
    message: Schema.String,
  }),
  Schema.Struct({
    type: Schema.Literal('bye'),
    reason: Schema.Literals(['replaced', 'shutdown', 'version']),
  }),
])
export const decodeEditorMessage = Schema.decodeUnknownResult(EditorMessage)
export const decodeServerMessage = Schema.decodeUnknownResult(ServerMessage)
