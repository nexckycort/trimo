import { Schema } from 'effect'

export const ExportReport = Schema.Struct({
  container: Schema.Literals(['mp4', 'm4a']),
  mime: Schema.String,
  durationUs: Schema.Int,
  sizeBytes: Schema.Int,
  averageBitrate: Schema.NullOr(Schema.Int),
  video: Schema.NullOr(
    Schema.Struct({
      codec: Schema.NullOr(Schema.String),
      codecString: Schema.NullOr(Schema.String),
      width: Schema.Int,
      height: Schema.Int,
      sampledFps: Schema.NullOr(Schema.Number),
      sampledPackets: Schema.Int,
    })
  ),
  audio: Schema.NullOr(
    Schema.Struct({
      codec: Schema.NullOr(Schema.String),
      codecString: Schema.NullOr(Schema.String),
      channels: Schema.Int,
      sampleRate: Schema.Int,
    })
  ),
})
