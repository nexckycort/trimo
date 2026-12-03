# 2. The engine boundary

## Decision

JavaScript owns the project and the editing model (`packages/core`). The native engine (`apps/mobile/modules/trimo-engine`) owns everything that touches media: decoding, composition, rendering, thumbnails and export. The only things that cross are a declarative timeline (`toEngineTimeline`, versioned by `ENGINE_SCHEMA_VERSION`) and transport commands (`play`, `pause`, `seek`).

The module uses the Expo Modules API.

## Why

- Frames never cross the JS bridge, so the preview's speed doesn't depend on the JS thread.
- Each platform uses the editing framework built for it (AVMutableComposition, Media3 `Composition`); the same composition later feeds export (`AVAssetExportSession`/`AVAssetWriter`, Media3 `Transformer`), so preview and export match.
- Expo Modules integrate with prebuild and need the least native tooling for a TypeScript developer.

## Revisit when

- Re-parsing the whole timeline on each edit becomes measurable: send diffs.
- One player needs several views, or export needs the player: move the player into an Expo `SharedObject`.
- Thumbnails or waveforms need zero-copy into Skia: consider Nitro Modules or Skia native buffers for that path only.
