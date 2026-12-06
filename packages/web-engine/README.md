# Web engine

## Derived media

Call `createReversedMedia({ assetId, source, inUs, outUs, signal, onProgress })`
with the original video as a `Blob` and the source trim range in integer
microseconds, up to 30 seconds. The promise returns the derived core `Asset`, ready to pass to
`reverseClip` with the same trim range. It is stored in OPFS at
`media/<assetId>-<inUs>-<outUs>.mp4`. The output contains upright H.264 video
and reversed audio when the source has an audio track. The engine uses AAC
where the browser can encode it and Opus otherwise.

Both `signal` and `onProgress` are optional. Progress goes from 0 to 1 after
the output is committed to OPFS. Aborting rejects the job with the signal's
reason. Queued requests and active workers can both be cancelled. A completed
file with the same source ID and range is reused.
