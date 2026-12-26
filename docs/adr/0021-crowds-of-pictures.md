# 21. A crowd of pictures is drawn in one pass

## Context

The tunnel template shows up to twenty photos and videos flying past the camera at once. On Android every overlay lane is an input of Media3's compositor, with a frame processor, textures and a queue of its own, and every playing video is a decoder. Low-end phones cannot afford twenty of either.

## Decision

- **Pictures.** When more than four lanes of plain pictures (local files without masks, adjustments or cutouts) sit on top of every video, `StillCards` draws them all as quads in one effect over the composed frame. Fewer pictures keep their own lanes. iOS and the web already draw every layer in one pass.
- **Videos.** A card is a small still of its video (`<asset id>-still`) while it is far away, and plays only when it is close. The layers are laid out so at most two videos play at once.
- **The covered main track.** The template keeps one slot per pick in the main track, hidden behind the picture of the room. `toEngineTimeline` sends that picture instead of the silent clips it fully covers, so nothing decodes a video nobody sees. This holds for any project, and the timeline keeps its shape, so `ENGINE_SCHEMA_VERSION` stays.
- **Layers.** Their ids start with `tunnel-`, and `syncNestedLayers` rebuilds them from the slots after every edit in the template editor.

## Consequences

- Where a far picture crosses a near video, the picture is on top.
- Texts are drawn over every layer, so the year on the wall fades out while cards fly in front of it.
