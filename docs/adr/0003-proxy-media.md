# 3. Proxy media for preview

## Decision

Every imported video gets a proxy: H.264, long side at most 1280 px, a keyframe every 8 frames and no B-frames, stored at `<documents>/proxies/<assetId>.mp4`. Preview, scrubbing and thumbnails play the proxy when it exists; export always reads the original.

Proxies are a cache, not project data: they are not in the project file and can be deleted and regenerated at any time. They're built in the background by the native engine (`createProxy`), one at a time so they never compete with playback. While the iOS editor waits for heavy videos in its dialog nothing plays, so it builds two at once, except two videos above 1080p. One that fails next to another is tried again alone.

## Why

- Phone cameras record 4K/HEVC with a keyframe every 1–2 s. A seek to a frame in between decodes every frame since the last keyframe, which is what makes scrubbing lag on low- and mid-range phones.
- With a keyframe every 8 frames a seek decodes at most 7 extra frames of a 720p stream, cheap even on entry-level hardware decoders.
- 720p is the most a phone preview shows (the preview is smaller than the screen), so nothing visible is lost.

## Consequences

- Proxies are kept even when the original only lives in the gallery ([ADR 17](0017-gallery-references.md)): they are what keeps scrubbing fluid.
- Import costs a background transcode and disk space (~3 Mbps). The original is playable until its proxy is ready.
- Android opens the editor with the originals at every resolution. A single background transcode leaves decoder capacity for preview. Seeking through high-resolution originals can still lag until their proxies are ready. Playback adopts ready proxies when paused.
- The iOS editor waits only for heavy videos: the ones above 720p (long side over 1280 px or short side over 720 px) and the ones whose size is unknown. While their proxies are built it shows a dialog with their progress and a Skip button, because scrubbing those originals can lag. Skipping keeps building them in the background.
- A video up to 720p opens at once (`opensAtOnce` in `proxy-gate.ts`): its original decodes cheaply enough to scrub while its proxy, still needed for the short keyframe interval, is built in the background. On iOS, in a mixed project the dialog counts and waits for the heavy videos only.
- Whatever is still building with no dialog up (all videos on Android, light videos or skipped ones on iOS) shows as a 2 px progress line under the editor header. It sits over the layout without changing it, takes no touches and re-renders only itself, once per percent.
- The web editor shows the progress over the preview without blocking it.
- Deleting a project must delete its proxies.
- Proxies share a 1 GB budget (`PROXY_BUDGET_BYTES` in `core`). Over it, the home screen evicts the proxies of the projects unused for longest; the last used project always keeps its own, whatever they weigh. Reopening an evicted project plays the originals until its proxies are rebuilt.
