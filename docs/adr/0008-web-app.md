# 8. The web app

## Decision

The web editor is `apps/web`, a static single-page app built with Vite, React, TanStack Router and shadcn/ui on Tailwind. It's hosted on Cloudflare Pages on its own subdomain, separate from the landing, with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`.

- It shares `@trimo/core` with the mobile app: the project model, editing operations, history and project-file migrations are the same code.
- Colors and strings come from workspace packages shared with mobile, so [ADR 6](0006-themes.md) holds on both: shadcn's CSS variables are generated from the theme palettes, never written by hand.
- Projects are the same `.trimo` files. The web keeps them, their media and proxies in OPFS; there are no accounts and nothing is uploaded.
- The timeline is drawn on a canvas outside React's render cycle, like the Skia `Picture` on mobile: scroll, zoom and the playhead never trigger a React render.
- Editor tools go through a registry, as on mobile (`docs/editor-tools.md`).

## Why

- The editor runs entirely on the client, so server rendering would add a server and gain no speed.
- React Native Web would reuse the mobile components, but Skia on the web is a large CanvasKit download and Reanimated has no UI thread there; the web gets a desktop-native UI instead.
- Cross-origin isolation is required for `SharedArrayBuffer` ([ADR 7](0007-web-engine.md)), and it would break the landing's embeds, so the editor gets its own origin.

## Consequences

- UI components are written twice (React Native and DOM), but their tokens, strings and editing logic are shared.
- A project moves between web and phone by exporting and importing its `.trimo` file.
