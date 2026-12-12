# Android effects playback investigation — 2026-12-11

Historical investigation. The results below describe the December 11 candidate. See [the December 12 Xiaomi validation](android-effects-2026-12-12.md) for the subsequent physical-device reproduction, additional causes and clean-release results. Emulator testing was stopped at the user's request.

## Devices and reproduction

- Xiaomi 11T Pro, Android 14: release builds, six clips with 500 ms dissolves and rotated 4K sources with 720 × 1280 proxies. Existing projects were preserved. The reporter's original phone and project were unavailable.
- `trimo_low_api35`, Android 15, two CPU cores, 2560 MB RAM, 720 × 1600: functional tests on release builds. These results do not establish phone performance budgets.

The checked-in `effects` project uses the existing four-second H.264 fixture six times, alternating Glitch, VHS and Sparkle. Its duration is 21.5 seconds. The tests switch those effects before or inside a transition, compare actual preview images through later cuts, check native playback completion, and check replay from the beginning.

## Evidence and changes

Perfetto showed the shared effects thread becoming idle during the stall, rather than spending that interval inside a long GL draw. Initial captures had a full output texture pool and ready input frames. A separate paused-start capture identified a secondary input with only its final frame, at 14,433,333 µs, while the primary requested 14,449,000 µs. The compositor required two secondary frames, but the next item could not supply lookahead before playback advanced.

Each input now reports its current stream's final timestamp. That final frame remains usable until the next item supplies another frame; other frames retain the normal nearest-timestamp selection. Only the primary input signals the end of the shared output, so ending a secondary clip does not end the composition.

Layered previews use seek redraw with the local composition replay-cache extension removed. Surface redraw previously issued an away/back pair of seeks immediately; it now waits for each seek's frame before returning to the original position. Queued seeks also wait for the initial composition frame. Serializing redraw fixed a black-preview regression that appeared in the clean R8 build when adding an image overlay.

A further capture showed the native clock reaching 25 seconds in a 21.5-second project. Preview transport now pauses and emits completion when it reaches the project's duration, using the existing 100 ms native clock. The resulting release passed the completion assertion, but the new replay check stopped at 00:00. That remains unresolved; the change is not ready to merge.

The patched modules are `media3-common:1.11.1-trimo.2`, `media3-exoplayer:1.11.1-trimo.4` and `media3-effect:1.11.1-trimo.8`. Their final AARs contain no temporary queue-logging markers. The app no longer contains the temporary trace-dump helper.

## Results

| Check                                                               | Baseline                                           | Latest evidence                                            |
| ------------------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------- |
| Switch effects, then play through later cuts                        | Fail: identical preview images, pixel difference 0 | Pass in the final R8 run before the replay assertion       |
| Native playback stops at the project end                            | Could exceed 25 s for a 21.5 s project             | Pass with the duration bound                               |
| Replay from the end                                                 | Not covered by the original regression             | **Fail:** remains at 00:00; fix pending                    |
| Paused overlay placement, resize and drag preserve the source frame | Cache-removal candidate produced black frames      | Pass in final R8 run                                       |
| Paused filters repaint the same frame                               | —                                                  | Pass in final R8 run                                       |
| Inside-transition effect case                                       | Initial selection hit the transition button        | Selection corrected; final rerun interrupted               |
| Reopen project and restore edits/history                            | —                                                  | Earlier run passed; final rerun skipped after interruption |
| Mobile unit tests                                                   | —                                                  | 334 passed                                                 |
| Native JVM unit tests                                               | —                                                  | 23 passed                                                  |
| Mobile/e2e typechecks, e2e lint and formatting                      | —                                                  | Passed                                                     |
| Latest Xiaomi installation and final validation                     | —                                                  | Pending; phone unavailable                                 |

The last R8 run was `01a26842-7ad3-7373-9c25-9aeea65ef4d9`: overlay and paused filters passed, the first effect case passed movement and completion but failed replay, the second effect case was interrupted, and reopen was skipped. No emulator testing will continue without a new user instruction.

An earlier instrumented release on the Xiaomi completed Glitch → VHS → Sparkle and playback from around 14 s. In its screen recording, the picture changes at 73.33 s (project 16 s) and 76.67 s (project 19 s), and Play is restored at 80 s (project 21 s). The recording has no audio track. This does not validate the later clean release, serialized redraw, or duration-bound transport on the phone.

## Builds and next validation

The final release build with R8 and both ARM64 and x86-64 succeeded, as did the native unit suite:

```sh
cd apps/mobile/android
./gradlew :app:assembleRelease :trimo-engine:testDebugUnitTest -PreactNativeArchitectures=arm64-v8a,x86_64 -Pandroid.enableMinifyInReleaseBuilds=true
```

Native iterations reused the unchanged release JavaScript bundle. Before returning the Xiaomi to normal use, install the clean APK to replace the instrumented build, preserving app data. Reproduce effect changes and transitions, then completion and replay; fix the replay failure before merging. The reusable e2e flows clear app data and must not be run on a phone containing user projects.

Scrub latency, play latency, memory and timeline frame budgets were not remeasured; their status remains as documented in `docs/performance.md`. This investigation does not validate 4K export.
