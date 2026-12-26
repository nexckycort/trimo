# 21. A crowd of pictures is drawn in one pass

## Context

The tunnel template shows up to twenty photos and videos flying past the camera at once. On Android every overlay lane is an input of Media3's compositor, with a frame processor, textures and a queue of its own, and every playing video is a decoder. Low-end phones cannot afford twenty of either.

## Decision

- **Pictures.** When more than four lanes of plain pictures (local files without masks, adjustments or cutouts) sit on top of every video, `StillCards` draws them all as quads in one effect over the composed frame. Fewer pictures keep their own lanes. iOS and the web already draw every layer in one pass.
- **Videos.** A card is a small still of its video (`<asset id>-still`) while it is far away, and plays only when it is close. At most two videos play at once, the background included: one card over a video, two over a photo.
- **The background.** The template keeps one slot per pick in the main track, and the first one is the background. The other slots are only flown as cards, so `toEngineTimeline` sends the first one alone, zooming for the whole length and repeated when it is short. The timeline keeps its shape, so `ENGINE_SCHEMA_VERSION` stays.
- **Layers.** Their ids start with `tunnel-`, and `syncNestedLayers` rebuilds them from the slots after every edit in the template editor.

- **The burst.** The burst template reuses the background and the cards, then cuts between full-screen pictures about twelve times a second. Seeking a decoder that often is impossible, so every pick is shown as a still, and no card plays. Layers start with `burst-`. Their textures are 1024×512 for wide pictures, so twenty of them take about 55 MB instead of 110 MB.

## Consequences

- Where a far picture crosses a near video, the picture is on top.
- Texts are drawn over every layer, so the year on the wall fades out while cards fly in front of it.
