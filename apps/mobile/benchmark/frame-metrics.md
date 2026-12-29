# Timeline frame metrics

## Editing

For each action in `t10`, measure from the start of `trimo:edit`. The existing `editMaxMs` ends in a React effect. Skia can draw the new track independently. `editBufferMaxMs` measures the slowest first SurfaceView buffer available on the app main thread. `editLatchMaxMs` and `editLatchAvgMs` use the first subsequent SurfaceFlinger latch on the layer active across all four actions. The benchmark rejects missing or ambiguous samples. These timings indicate when a frame could reflect the change. Verify the actual content with the split, delete and undo flows in `editor-timeline.e2e.ts`.

## Gestures

Pinch on the ruler so the main track mute button cannot intercept a finger. The pinch metric rejects iterations with missing gestures, insufficient frames or video seeks during a gesture.

The timeline is a Skia `SurfaceView`, which the platform's frame metrics don't see. `TimelineFramesMetric` counts its frames where they reach the screen: the drops of the `BufferTX` counter SurfaceFlinger writes for the timeline's layer inside each `bench:drag` window. The frame period comes from the `VSYNC-app` counter, not from the refresh rate the display reports (the Xiaomi 11T Pro reports 60 Hz and runs at 57.1).

A gap of more than 1.5 periods between two latched frames is missing frames, and the metric says why:

- `timelineDroppedFrames`: Frames missing while the UI thread was working or had queued a buffer. This is the number the "0 dropped frames" budget is about.
- `timelineDwellMs`: Time without a frame while the UI thread was idle: the playhead sat snapped on a clip edge, or a pinch was at the zoom limit, so there was nothing to draw.
- `timelineActivationMs`: From the start of the drag to its first frame: the pan gesture's activation distance.
- `timelineTailMs`: From the last frame to the end of the window: the playhead clamped at the end of the timeline, or a fling that came to rest.
- `timelineFps`: `displayHz` scaled by the share of frames that were not dropped. Idle time doesn't lower it.
- `timelineFrameP99Ms`, `timelineFrameMaxMs`: Frame-to-frame times, without the idle gaps.
- `timelineDoublePresents`: Choreographer frames in which the UI thread presented the timeline twice.
- `previewFps`: Frames the video preview's layer showed per second of drag.
- `traceLostCpus`: CPUs whose kernel trace buffer overflowed. Anything above 0 makes the iteration's frame numbers invalid, and `summarize.ts` says so under its table.

The frame scenarios record with their own Perfetto config (`FRAMES` in `TrimoBenchmark.kt`): scheduling, graphics, input and view events only, with an 8 MB kernel buffer per CPU. Macrobenchmark's default config lost events on the Xiaomi's big cores, which showed up as frame gaps of 190–470 ms that never happened.

## Scrubbing

`scrubSettleMs` measures from the end of `bench:gesture` to SurfaceFlinger's last preview buffer latch for the final seek. The busiest SurfaceView is the timeline. A frame already shown at the stop costs zero. Holding still for 300 ms only matters if lifting the finger triggers another seek. Missing markers or a missing final frame invalidate the run.
