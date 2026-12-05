# Trimo

A free, open-source video editor for iOS and Android that feels as fluid as the best commercial ones.

| Project | What it is |
| --- | --- |
| [`apps/mobile`](apps/mobile/README.md) | The iOS and Android app (Expo, React Native) |
| `apps/web` | The web editor for Chrome and Edge on desktop (Vite, React, TanStack Router, shadcn/ui) |
| `apps/mobile/modules/trimo-engine` | The native media engine: AVFoundation on iOS, Media3 on Android |
| `packages/core` | The editing model: project, clips, undo/redo, project files |
| `packages/theme` | The color palettes (light, dark, media) and spacing |
| `packages/i18n` | The Spanish and English strings |
| [`docs`](docs) | Architecture decisions and technical docs |

## Getting started

One script installs [mise](https://mise.jdx.dev), then [Bun](https://bun.sh) and [pnpm](https://pnpm.io) at the versions pinned in `mise.toml`, and the dependencies:

```sh
scripts/setup.sh
pnpm tc     # typecheck every project
pnpm test   # test every project
```

To run the app you need Xcode (iOS) or the Android SDK. See [`apps/mobile`](apps/mobile/README.md).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Rules for coding agents (and whoever works with them) are in [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)
