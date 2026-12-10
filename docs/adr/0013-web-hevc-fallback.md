# 13. HEVC decoding on the web

## Decision

When the browser cannot decode a video codec itself, the web engine falls back to decoding it in WebAssembly with the HEVC decoder from [hevc.js](https://hevcjs.dev) (`@hevcjs/core`, MIT), wired as a [Mediabunny custom decoder](https://mediabunny.dev) in `packages/web-engine/src/hevc/`. It covers HEVC Main and Main 10, the profile every recent iPhone records, and claims only the profiles the platform reports as unsupported. Native WebCodecs decoding stays untouched: the fallback loads its 336 KB wasm (~115 KB compressed) only when an HEVC track is actually decoded, decodes in a dedicated worker, and never runs on phones.

This amends [ADR 1](0001-platform-codecs.md), which predicted the need: *"If that becomes a real need, the fallback is an LGPL-only FFmpeg build used just for demuxing/decoding, behind a new ADR."* hevc.js replaces that hypothetical FFmpeg build: an independent, MIT-licensed HEVC decoder built for exactly this niche, an order of magnitude smaller than ffmpeg.wasm, and conformant bit-exactly with the whole JCT-VC HEVC v1 suite.

## Why

- Chrome and Edge have no software HEVC decoder and never will (the Chromium API owners decided so): HEVC decodes only where the platform's GPU does. iPhones record HEVC by default, so a large share of user videos were rejected at import.
- The encoder side needs nothing: H.264 encoding through WebCodecs is everywhere, so export keeps [ADR 1](0001-platform-codecs.md) and [ADR 7](0007-web-engine.md) unchanged — decode-only fallback, encode always through the platform.
- The decoder registers through Mediabunny's public custom-decoder hook, which the engine already uses for demuxing, proxies, thumbnails and export ([ADR 7](0007-web-engine.md)). One registration per JavaScript context (the page and each engine worker) gives every decode path HEVC: import, proxy generation, timeline thumbnails, preview and export.
- Decode performance is the trade: about 145 fps at 1080p and 32 fps at 4K, single-threaded wasm. Preview stays smooth through the proxy ([ADR 3](0003-proxy-media.md)), which converts in the background at roughly real time; scrubbing a 4K HEVC original before its proxy exists, and exporting one, run slower than native codecs, with the usual progress UI. Waiting for a threaded wasm build or a faster machine beats sending videos to a server.

## Consequences

- Every JavaScript context that decodes video (the page and each engine worker) registers the decoder before its first decode; registration is a cheap, memoized promise that imports mediabunny dynamically, so the class lands in the same module instance every importer shares.
- `@hevcjs/core` is a web-only dependency and its wasm build is checked into the repo (`src/hevc/wasm/`, marked generated); the mobile app keeps platform codecs only.
- HEVC is a patented codec (Access Advance and others). hevc.js is an independent implementation and grants no patent license; using HEVC at all carries the same consideration as the platform decoders ADR 1 already relies on. Third-party notices note the library.
