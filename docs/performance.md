# Performance budgets

Trimo must feel instant on low- and mid-range phones. These budgets are requirements, not goals: a change that breaks one is a bug.

## Reference devices

- **Low**: an Android phone with 4 GB of RAM and an entry-level SoC (Galaxy A1x, Moto G-series, Redmi 1x class).
- **Mid**: an Android phone with 6–8 GB of RAM (Galaxy A5x class) and an iPhone two generations old.

Measure on a release build, never on a debug build or a simulator.

## Budgets

| What | Budget on the low device |
| --- | --- |
| Timeline scroll, fling, pinch | Every frame at the display refresh rate; 0 dropped frames in a 10 s drag |
| Scrubbing | The preview shows the frame under the playhead within 100 ms of stopping |
| Play after tap | Audio and video start within 150 ms |
| Split, delete, undo | The timeline reflects it in the next frame |
| Cold start to the projects list | Under 1.5 s |
| Open a project | Under 500 ms to an interactive timeline |
| Memory while editing a 10-clip 1080p project | Under 400 MB |

## Rules that keep them

- Gestures, the playhead and timeline drawing run on the UI thread; they never wait on JS or React (see AGENTS.md).
- No allocation per frame in worklets or native time loops: Skia paints are created once, native events reuse their objects.
- Preview plays proxies ([ADR 3](adr/0003-proxy-media.md)) and renders at the view's pixel size, never at the export size.
- Background work (proxies, thumbnails) runs one job at a time so it never competes with playback.
- Thumbnails are small (160 px) and decoded off the UI thread.

## How to measure

- Android: `adb shell dumpsys gfxinfo app.trimo framestats` around a recorded drag, and Perfetto for the engine.
- iOS: Instruments, Animation Hitches and Time Profiler.
- React: the React Native DevTools profiler to confirm no component renders during a drag or playback.
