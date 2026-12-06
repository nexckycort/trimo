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

Call
`createCutoutMatte({ assetId, source, kind, inUs, outUs, proxy, signal, onProgress })`
with a video or image `Blob`. Pass `kind: 'image'` with `inUs: 0` and
`outUs: 0` for a photo. For a video the engine checks the optional
`proxy` and then OPFS's `proxies/<assetId>.mp4` before using the original.
Pass the returned asset and the original range to `applyCutout`. The matte
is stored at `media/matte-<assetId>-<inUs>-<outUs>.mp4` or
`media/matte-<assetId>-0-0.png`.

## Compositor integration

Resolve `EngineCutout.uri` alongside the overlay media and pass it to
`openCutoutSource` from `src/cutout/effect.ts`. Give each active matte its
own source. Map composition time through `matteTimeUs` and seek the matte
when seeking the overlay. The source owns its frames. Use the frame from
`frameAt` to import a WebGPU external texture for the current draw, and
call `close` when retiring the source. If an active matte frame is pending,
wait for its wake callback before drawing that overlay. Apply
`cutoutAlpha` from `cutoutWgsl` to the overlay's straight alpha using source
UV coordinates and the feather setting from `EngineCutout`.
