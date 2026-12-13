---
name: trimo-motion
description: Create editable motion graphics in Trimo or render complex FFrames scenes externally and import them through Trimo MCP.
---
# Trimo Motion
Connect to the editor, call `get_state`, and check project duration, canvas and revision. All times are integer microseconds. Prefer `add_motion_graphic` for titles, lower thirds, credits, telemetry, normalized route paths and supplied waveform amplitudes. Use the current revision and never overwrite a concurrent user edit. The call creates ordinary text layers, image overlays and transform keyframes in one undo step.

For 3D, Lottie, shaders, complex SVG or procedural video, use the official FFrames skill (`npx skills add https://fframes.studio`) in a separate trusted project. Review generated Rust before compiling/running it. Use FFrames `frame`, `inspect` and `strip` for visual QA when supported by the installed version, then render using its CLI. Import the finished file using `import_fframes_render`. For overlays, prefer a tested transparent format or use a solid color background and pass its hex color as `chroma`. Imported renders remain editable as clips, not as individual vector objects. Do not claim FFrames output was rendered or verified before running the appropriate commands.

After editing, call `get_state` and `preview_frame` at representative times. Check visible title legibility, edges, overlap and contrast. Export only on user request. See `docs/motion-graphics.md`.
