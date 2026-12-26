# 21. A crowd of pictures is drawn in one pass

## Context

The tunnel template shows up to twenty photos and videos flying past the camera at once. On Android every overlay lane is an input of Media3's compositor, with a frame processor, textures and a queue of its own, and every playing video is a decoder. Low-end phones cannot afford twenty of either.

## Decision

- **Pictures.** When more than four lanes of plain pictures (local files without masks, adjustments or cutouts) sit on top of every video, `StillCards` draws them all as quads in one effect over the composed frame. Fewer pictures keep their own lanes. iOS and the web already draw every layer in one pass.
- **Videos.** A phone cannot decode every card, so when the template is made `extractShots` decodes each video once and saves short runs of small pictures, 100 ms apart. A far card plays its run back and forth, and becomes the real video when it is close. At most two videos play at once, the background included: one card over a video, two over a photo.
- **Runs.** An overlay can carry `run`, the pictures it shows one after another and how long each one lasts, so a moving card is one layer instead of one per picture. This changed the timeline shape: `ENGINE_SCHEMA_VERSION` 15. The web engine unrolls runs into plain overlays (`unrolled`).
- **The background.** The template keeps one slot per pick in the main track, and the first one is the background. The other slots are only flown as cards, so `toEngineTimeline` sends the first one alone, zooming for the whole length and repeated when it is short.
- **Layers.** The project only stores a mark and the pictures the scene needs, with ids that start with `tunnel-` or `burst-`. `toEngineTimeline` places the cards (`tunnelScene`, `burstScene`). Changing the framing, the start or the video of a slot takes its shots again. Projects made before the runs keep showing the still of each video until then.
- **The burst.** The burst template keeps nineteen moving videos on screen and then cuts between them twelve times a second. Its shots are framed runs of eight pictures plus the moments the cuts show, so only the background is a real video.
- **Hundreds of pictures.** `StillCards` decodes them in the background in the order they appear and uploads each one shortly before it is drawn, at most two per frame. Wide pictures use textures half as tall, and crowds of more than 64 use 16-bit color: the burst's 190 pictures take about 110 MB.

## Consequences

- Where a far picture crosses a near video, the picture is on top.
- Texts are drawn over every layer, so the year on the wall fades out while cards fly in front of it.
