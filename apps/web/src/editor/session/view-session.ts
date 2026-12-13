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
  selection: Schema.optionalKey(
    Schema.NullOr(
      Schema.Struct({
        scope: Schema.Literals([
          'clip',
          'audio',
          'text',
          'overlay',
          'transition',
          'filter',
        ]),
        id: Schema.String,
      })
    )
  ),
  menu: Schema.optionalKey(Schema.NullOr(Schema.String)),
  panelId: Schema.optionalKey(Schema.NullOr(Schema.String)),
})

export type ViewSession = Required<Omit<typeof ViewSession.Type, 'version'>>

export const NO_VIEW_SESSION: ViewSession = {
  playheadUs: 0,
  view: null,
  selection: null,
  menu: null,
  panelId: null,
}

const decode = Schema.decodeUnknownOption(Schema.fromJsonString(ViewSession))

export const decodeViewSession = (json: string | null): ViewSession => {
  const saved = Option.getOrNull(decode(json))
  return saved
    ? {
        playheadUs: saved.playheadUs,
        view: saved.view,
        selection: saved.selection ?? null,
        menu: saved.menu ?? null,
        panelId: saved.panelId ?? null,
      }
    : NO_VIEW_SESSION
}

export const encodeViewSession = (session: ViewSession) =>
  JSON.stringify({ version: 1, ...session })
