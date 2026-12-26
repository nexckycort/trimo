# Trimo Web

The web editor, live at <https://trimo-editor.evuo.cc>. A static single-page app built with Vite, React, TanStack Router, Tailwind and shadcn/ui. It supports desktop Chromium only (Chrome and Edge): it needs WebCodecs, WebGPU and cross-origin isolation.

It shares `@trimo/core` with the mobile app, so editing operations, undo/redo and project files are the same code. Projects are `.trimo` files kept in the browser's origin private file system (OPFS) with their media and proxies; they open on the phone too. Nothing is uploaded.

## Development

Run `scripts/setup.sh` from the repo root first.

```sh
cd apps/web
bun run dev        # Vite dev server
bun run build      # production build into dist/
bun run preview    # serve dist/
```

`dev`, `build` and the benchmarks first build the Signalsmith Stretch module in `packages/web-audio`. The dev and preview servers send the same COOP/COEP headers as production (`public/_headers`), so `SharedArrayBuffer` works locally.

### Nexo

Feature flags, error reports and the Help and feedback dialog go through [Nexo](https://www.npmjs.com/package/@nexckycort/nexo) (`src/nexo/nexo.ts`). Copy `.env.example` to `.env` and fill in:

- `VITE_NEXO_URL`: the Nexo API.
- `VITE_NEXO_KEY`: a public key (`pk_…`). Never a secret `sk_…` key: `VITE_` values ship inside the bundle.

Without them, and always in end-to-end builds, Nexo stays off: no network, the flags keep their defaults (`src/nexo/flag-defaults.ts`) and the projects page hides Help and feedback. The deploy reads them from the `NEXO_URL` and `NEXO_WEB_KEY` repository variables.

## Layout

- `src/routes`: TanStack Router routes: the projects page, the editor (`editor.$projectId`) and batch compression.
- `src/editor`: the editor page, its store, transport and preview, and one folder per tool (`text`, `audio`, `overlay`, `captions`…).
- `src/agent`: pairing consent, bridge connection, and MCP command handling for the open editor.
- `src/editor/tools`: the tool registry, as on mobile ([`docs/editor-tools.md`](../../docs/editor-tools.md)).
- `src/editor/timeline`: the timeline, drawn on a canvas in a worker, outside React's render cycle.
- `src/media`, `src/storage`, `src/projects`, `src/project-io`: media import and proxies, OPFS storage, the project list and `.trimo` import/export.
- `src/export`, `src/compress`: export and batch compression.
- `src/theme`: generates shadcn's CSS variables from `@trimo/theme`.
- `src/components/ui`: the shadcn/ui kit, one component per file.
- `e2e`: end-to-end flows. `bench`: performance benchmarks. `demo`: a reproducible demo recording ([its guide](demo/README.md)).

The video engine is [`packages/web-engine`](../../packages/web-engine/README.md) and the audio engine is [`packages/web-audio`](../../packages/web-audio/README.md).

## MCP agents

The editor can connect to a local MCP client through [`trimo-mcp`](../mcp/README.md). Pairing links open an explicit consent dialog; the editor stays connected only while this tab is open.

## Rules

- Colors come only from `@trimo/theme`, through the Tailwind color utilities; never as literals ([ADR 6](../../docs/adr/0006-themes.md)). Strings come from `@trimo/i18n/web`.
- Scroll, zoom and the playhead never trigger a React render.
- Every resource the editor loads must be same-origin or served with CORP/CORS headers, or cross-origin isolation blocks it.
- Only platform codecs through WebCodecs; no ffmpeg.wasm ([ADR 1](../../docs/adr/0001-platform-codecs.md)).

Design: [ADR 7](../../docs/adr/0007-web-engine.md) (engine) and [ADR 8](../../docs/adr/0008-web-app.md) (app).

## Checks

```sh
bun run typecheck
bun run test       # unit tests for pure logic
bun run e2e        # builds, serves and drives the editor in Google Chrome
```

The end-to-end flows need Google Chrome, because Playwright's Chromium has no H.264 decoder. Flows that render frames need a hardware GPU and are skipped in CI. See [Web end-to-end tests](../../docs/testing.md#web-end-to-end-tests).

Benchmarks run a production build in a browser and report frame times: `bun run bench:timeline`, `bench:panels` and `bench:editor`. The last two decode H.264, so set `TRIMO_CHROMIUM_PATH` to a system Chrome.

## Deploy

Every merge to `main` that touches `apps/web`, `packages/web-engine` or `packages/web-audio` builds and deploys to Cloudflare Pages ([`deploy-web.yml`](../../.github/workflows/deploy-web.yml)). A change in a shared package such as `core` reaches the site with the next deploy, or right away by running the workflow by hand. `bun run deploy` deploys by hand with Wrangler.
