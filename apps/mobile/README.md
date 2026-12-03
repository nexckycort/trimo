# Trimo Mobile

The iOS and Android editor app (Expo, development builds only: the native engine in `modules/trimo-engine` doesn't run in Expo Go).

## Development

```bash
pnpm install
pnpm --filter @trimo/mobile exec expo install --fix
pnpm --filter @trimo/mobile ios
pnpm --filter @trimo/mobile android
```

Test performance on a release build on a mid-range device, never on a debug build.

## Layout

- `src/app`: routes (Expo Router).
- `src/editor`: the editor screen, its store and the timeline.
- `src/lib`: storage and media import.
- `modules/trimo-engine`: the native media engine (AVFoundation on iOS, Media3 on Android). JavaScript only sends it the timeline and play/pause/seek commands; frames never cross into JS.

## Checks

```bash
pnpm --filter @trimo/mobile typecheck
pnpm --filter @trimo/mobile test
```
