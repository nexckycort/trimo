import { Option, Schema } from 'effect'
import { decodeProjectRecord } from './project-file.ts'
import { type Template, TEMPLATE_VERSION } from './template.ts'

export type DecodedTemplate =
  | { _tag: 'Ok'; template: Template }
  | { _tag: 'Corrupt' }
  | { _tag: 'FromNewerVersion'; version: number }

const TemplateJson = Schema.fromJsonString(
  Schema.Struct({
    version: Schema.Number,
    id: Schema.String,
    name: Schema.String,
    createdAt: Schema.Number,
    project: Schema.Record(Schema.String, Schema.Unknown),
  })
)
const decodeEnvelope = Schema.decodeUnknownOption(TemplateJson)

export const decodeTemplate = (json: string): DecodedTemplate => {
  const envelope = decodeEnvelope(json)
  if (Option.isNone(envelope)) return { _tag: 'Corrupt' }
  const file = envelope.value
  if (file.version > TEMPLATE_VERSION)
    return { _tag: 'FromNewerVersion', version: file.version }
  if (file.version !== TEMPLATE_VERSION) return { _tag: 'Corrupt' }
  const project = decodeProjectRecord(file.project)
  if (project._tag !== 'Ok') return project
  return {
    _tag: 'Ok',
    template: {
      version: TEMPLATE_VERSION,
      id: file.id,
      name: file.name,
      createdAt: file.createdAt,
      project: project.project,
    },
  }
}

export const encodeTemplate = (template: Template) => JSON.stringify(template)
