# Contributing to Trimo

Thanks for helping. Trimo is maintained by one person, so small, focused PRs get reviewed fastest.

## Setup

```sh
scripts/setup.sh
pnpm --filter @trimo/mobile exec expo install --fix
pnpm --filter @trimo/mobile ios       # or android
```

The native engine only runs in a development build (`expo run:*`), not in Expo Go.

## Before you open a PR

- Read [docs/architecture.md](docs/architecture.md): architecture, style guide and the hot-path rules.
- Read the [ADRs](docs/adr) for the area you touch.
- `pnpm tc && pnpm test` pass. The git hooks also lint, format, typecheck and reject files over 20 KB.
- UI or engine changes: attach a screen recording from a release build on a real device.
- One change per PR, conventional commit title (`feat(core): …`).

## Reporting bugs

Use the bug form. Include the device, OS version, app version and, if you can, the project file (`projects/<id>.json`) and a sample of the media that fails.

## Security

Don't open public issues for vulnerabilities: see [SECURITY.md](SECURITY.md).
