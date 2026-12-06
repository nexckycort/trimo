import { Option, Schema } from 'effect'

const Microseconds = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))

const ViewSession = Schema.Struct({
  version: Schema.Literal(1),
  playheadUs: Microseconds,
  view: Schema.NullOr(
    Schema.Struct({
      startUs: Schema.Finite,
      pxPerSecond: Schema.Finite.check(Schema.isGreaterThan(0)),
    })
  ),
})

export type ViewSession = Omit<typeof ViewSession.Type, 'version'>

export const NO_VIEW_SESSION: ViewSession = { playheadUs: 0, view: null }

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(ViewSession))

export const decodeViewSession = (json: string | null): ViewSession => {
  const saved = Option.getOrNull(decode(json))
  return saved
    ? { playheadUs: saved.playheadUs, view: saved.view }
    : NO_VIEW_SESSION
}

export const encodeViewSession = (session: ViewSession) =>
  JSON.stringify({ version: 1, ...session })
