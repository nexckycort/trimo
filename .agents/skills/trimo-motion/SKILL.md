---
name: trimo-motion
description: Create editable motion graphics in Trimo or render complex FFrames scenes externally and import them through Trimo MCP.
---
# Trimo Motion
Connect to the editor, call `get_state`, and check project duration, canvas and revision. All times are integer microseconds. Prefer `add_motion_graphic` for titles, lower thirds, credits, telemetry, normalized route paths and supplied waveform amplitudes. Use the current revision and never overwrite a concurrent user edit. The call creates ordinary text layers, image overlays and transform keyframes in one undo step.

For 3D, Lottie, shaders, complex SVG or procedural video, use the official FFrames skill (`npx skills add https://fframes.studio`) in a separate trusted project. Review generated Rust before compiling/running it. Use FFrames `frame`, `inspect` and `strip` for visual QA when supported by the installed version, then render using its CLI. Import the finished file using `import_fframes_render`. For overlays, prefer a tested transparent format or use a solid color background and pass its hex color as `chroma`. Imported renders remain editable as clips, not as individual vector objects. Do not claim FFrames output was rendered or verified before running the appropriate commands.

After editing, call `get_state` and `preview_frame` at representative times. Check visible title legibility, edges, overlap and contrast. Export only on user request. See `docs/motion-graphics.md`.

For independent geometric primitives, use `add_vector_scene` with bounded shape/color and transform keyframes. Each primitive becomes an independently editable overlay; changing its geometry requires regeneration. For a real audio-reactive timeline overlay, use `add_audio_visualizer` with a local audio/video path, source offset, duration, mode (`spectrum` or `waveform`) and color. Match the audio clip's source timing and regenerate after timing/mix changes. The live web transport spectrum is only a playback monitor. The Rust geometry executable is optional (`TRIMO_GRAPHICS_BIN`), never execute arbitrary Rust from tool input.

## Iterate using Agent Studio

Before final export, prefer `inspect_motion` or `contact_sheet` with a small interval and 8 samples; inspect actual audio with `inspect_audio`. Use `inspect_keyframes`, `inspect_layout`, `inspect_colors`, `detect_black_frames` and `validate_project` for diagnostics; warnings are sampled or approximate. Save named checkpoints with `save_checkpoint` before substantial edits and after them. Compare them with `compare_revisions` and go back with `restore_checkpoint` when needed. Read `get_feedback` and preserve its timestamp/layer/region; only resolve comments once addressed. Use `preview_range` for an inexpensive MP4 of one region, `render_range` for a final-quality segment, and `export_video` once the project is accepted. CLI `trimo shell`/`batch` share MCP tools and reuse pairing. See `docs/agent-studio.md` for limits and examples. For trusted FFrames code projects, use the upstream preview/inspect/strip commands or the local `trimo fframes` wrapper and then `import_fframes_render`.
