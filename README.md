# Trimo

![Trimo: fast video editing, free and open source. Android, iOS and Web.](.github/social-preview.jpg)

Trimo is a free, open-source video editor for Android, iOS and the web. It has no ads, no account and no watermark unless you turn it on. The one product rule is that it must be fast and have zero lag on low- and mid-range phones: every change is judged against the budgets in [`docs/performance.md`](docs/performance.md).

- Website: <https://trimo.evuo.cc>
- Web editor (desktop Chrome or Edge): <https://trimo-editor.evuo.cc>

## What it does

- A magnetic main track: split, trim, delete, duplicate, replace and reorder clips with no gaps, plus undo and redo.
- Clip speed with pitch kept, reverse, freeze frame and transitions.
- Overlays (picture-in-picture) with opacity, masks, blend modes, chroma key and background removal.
- Filters, color adjustments and imported 3D `.cube` LUTs.
- Keyframes and clip animations for position, scale and rotation; canvas sizes and a social-app preview for 9:16.
- Text with fonts, styles, templates and animations; per-word styling; stickers and emoji.
- Automatic captions from speech.
- Music, the sound of another video, voice-over, volume, fades, extracting a clip's audio and beat detection.
- Brand kits with reusable colors, fonts and logos.
- Export at 720p, 1080p or 4K, and batch video compression.
- Projects are `.trimo` files that open on the phone and on the web. Everything stays on the device; nothing is uploaded.
- Spanish and English, light and dark themes.

## Projects

| Project                                                                | What it is                                                                                |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [`apps/mobile`](apps/mobile/README.md)                                 | The Android and iOS app (Expo, React Native, Skia)                                        |
| [`apps/mcp`](apps/mcp/README.md)                                       | The `trimo-mcp` server for connecting local MCP clients to the web editor                 |
| [`apps/mobile/modules/trimo-engine`](apps/mobile/modules/trimo-engine) | The native media engine: Swift + AVFoundation on iOS, Kotlin + Media3 on Android          |
| [`apps/web`](apps/web/README.md)                                       | The web editor for desktop Chromium (Vite, React, TanStack Router, Tailwind, shadcn/ui)   |
| [`apps/landing`](apps/landing/README.md)                               | The website at trimo.evuo.cc (Astro)                                                      |
| [`apps/mobile/e2e`](apps/mobile/e2e/README.md)                         | End-to-end flows that drive the app's release build on an emulator                        |
| [`packages/core`](packages/core/README.md)                             | The editing model: project, editing operations, undo/redo, project files, engine timeline |
| [`packages/agent`](packages/agent)                                     | The agent bridge protocol, operation schemas and declarative timeline compiler            |
| [`packages/web-engine`](packages/web-engine/README.md)                 | The web video engine: WebCodecs, WebGPU compositor, proxies, export                       |
| [`packages/web-audio`](packages/web-audio/README.md)                   | The web audio engine: decode worker and `AudioWorklet` mixer                              |
| [`packages/theme`](packages/theme/README.md)                           | The color palettes (light, dark, media) and spacing                                       |
| [`packages/i18n`](packages/i18n/README.md)                             | The Spanish and English strings                                                           |
| [`docs`](docs)                                                         | Architecture decisions, performance budgets, testing and release guides                   |

## Architecture

- **One editing model.** `packages/core` is pure TypeScript shared by the app and the web editor: the project, every editing operation as a pure `(project, …) => project` function, undo/redo snapshots and versioned project files with migrations. Times are integer microseconds.
- **One engine boundary.** The UI sends the engine a declarative timeline (`toEngineTimeline`) plus `play`, `pause` and `seek`. Frames never reach the UI code ([ADR 2](docs/adr/0002-engine-boundary.md)).
- **Native engines on mobile.** AVFoundation on iOS and Media3 on Android own decoding, composition and export. The timeline is a Skia `Picture` drawn on the UI thread, so scrolling and playback never wait on React.
- **WebCodecs and WebGPU on the web.** Mediabunny demuxes and muxes, WebCodecs decodes and encodes with the hardware codecs, and WGSL shaders composite in a worker. Audio is mixed in an `AudioWorklet`. The page is cross-origin isolated for `SharedArrayBuffer` ([ADR 7](docs/adr/0007-web-engine.md), [ADR 8](docs/adr/0008-web-app.md)).
- **Platform codecs only.** No FFmpeg or bundled software encoders ([ADR 1](docs/adr/0001-platform-codecs.md)); on the web, codecs the browser cannot decode fall back to a wasm decoder ([ADR 13](docs/adr/0013-web-hevc-fallback.md)). Preview and scrubbing play proxies; export reads the originals ([ADR 3](docs/adr/0003-proxy-media.md)).
- **Local MCP bridge.** After installing the standalone binary, use `trimo mcp install codex` or `trimo mcp install claude` to register the editor in your client. The bridge connects to an open web editor tab after explicit consent. See the [MCP setup guide](apps/mcp/README.md).

Our code is TypeScript, Swift and Kotlin, with WGSL shaders. The web editor also loads third-party WebAssembly: Signalsmith Stretch for time-stretching, ONNX Runtime through Transformers.js for Whisper captions, and MediaPipe for background removal.

All decisions are in [`docs/adr`](docs/adr). Coding rules for people and agents are in [AGENTS.md](AGENTS.md).

## Getting started

One script installs [mise](https://mise.jdx.dev), then [Bun](https://bun.sh) and [pnpm](https://pnpm.io) at the versions pinned in `mise.toml`, the Argent CLI, and the dependencies:

```sh
scripts/setup.sh
pnpm tc     # typecheck every project
pnpm test   # test every project
```

The mobile app needs Xcode (iOS) or the Android SDK and runs only in a development build, not in Expo Go:

```sh
pnpm --filter @trimo/mobile exec expo install --fix
pnpm --filter @trimo/mobile android   # or ios
```

The web editor needs desktop Chrome or Edge:

```sh
pnpm --filter @trimo/web dev
```

See each project's README for more.

## Tests and CI

Tests use `bun:test` and sit next to the code they test; see [`docs/testing.md`](docs/testing.md).

- **Unit tests:** `pnpm test` at the root, or `bun run test` in one project.
- **App end-to-end:** `bun run e2e:android` drives the release build on an emulator ([`apps/mobile/e2e`](apps/mobile/e2e/README.md)).
- **Web end-to-end:** `bun run e2e` in `apps/web` drives a production build in Google Chrome.

`main` is protected: every change goes through a pull request and is squash-merged. The required checks are `quality-ok` (lint, format, typecheck, build and tests of each touched project), `web-e2e-ok` (the web end-to-end suite) and `Native fingerprint diff` (whether the change ships as a store build or an OTA).

## Deploys

- **Web editor:** every merge to `main` that touches `apps/web`, `packages/web-engine` or `packages/web-audio` deploys it to Cloudflare Pages ([`deploy-web.yml`](.github/workflows/deploy-web.yml)).
- **Website:** every merge to `main` that touches `apps/landing` deploys it to Cloudflare Pages ([`deploy-landing.yml`](.github/workflows/deploy-landing.yml)).
- **Mobile app:** every merge that touches the app ships an OTA update or a store build ([`docs/releases.md`](docs/releases.md)).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Rules for coding agents (and whoever works with them) are in [AGENTS.md](AGENTS.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)

## Motion graphics and FFrames

See [Trimo Motion](docs/motion-graphics.md) for editable presets, MCP graphics and external FFrames rendering.

### Agent Studio

See [the iteration guide](docs/agent-studio.md) for the shared MCP/CLI, partial rendering, motion/audio inspection, checkpoints and visual feedback.
