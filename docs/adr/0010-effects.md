# 10. Effects live on the clip and run once after framing

## Decision

A video effect is a property of a main clip, like its filter: `Clip.effect = { kind, intensity } | null`. The user picks it from **Effects** in the clip's tool bar and it covers the whole clip; splitting a clip keeps it on both halves and moving the clip carries it along.

Kinds: `glitch` (band displacement and an RGB split in bursts), `shake` (camera shake), `flash` (a white flash every 0.8 s), `zoomPulse` (a zoom kick every 0.6 s), `vhs` (chroma bleed, tracking wobble, scanlines and grain), `motionBlur` (a horizontal streak), `vignette`, `sparkle` (glow on highlights with twinkling stars) and `mirror` (the left half reflected onto the right). `intensity` (0–1, default 0.7) scales each one; 0 sends no effect to the engine.

- **Not timed layers.** Filter segments (`Project.filters`) grade the composed frame, overlays and all. An effect has to move or resample the clip itself (shake, zoom pulse, mirror, glitch), which every engine can already do per clip right after framing, so a per-clip effect costs at most one extra pass, and only on clips that have one. Timed effect layers can reuse the same shaders on the composed frame later.
- **Time is the clip's.** Animated effects read the time since the clip starts on the timeline, in seconds, so the preview, every export and every platform show the same frame at the same position, whatever the playback speed or the source trim.
- **Schema.** `effect` is an optional key, the way transitions, animations and LUTs were added: older files decode unchanged and `PROJECT_VERSION` stays. The engine timeline gains `EngineSegment.effect` and `ENGINE_SCHEMA_VERSION` goes up with it.

## How the engines render it

Each engine runs one shader per effect after the clip is framed on the canvas and before transitions, overlays and texts. The shader samples the framed clip at most nine times (motion blur), most at one to three; it sees coordinates with y pointing down, the canvas size in pixels, the clip time and the intensity, and uses the same sine-free hash on every GPU so the random parts (glitch bands, grain, stars) land on the same pixels.

- **Android**: an `EffectShaderProgram` in the item's effect list right after `FramingEffect`. Each kind compiles its own GLSL program from `#define`s; the intensity is read from the live timeline on every frame, so the slider doesn't rebuild the player.
- **iOS**: a Core Image kernel per kind, applied to the framed clip in `VideoLayer.image` (so transitions blend clips that already carry their effect).
- **Web**: a clip with an effect is framed into a canvas-sized texture first, then the effect pass draws it to the canvas, or into the transition's framed texture during a transition.

## Consequences

- An effect adds one full-frame pass to its clip and none to clips without one; a clip can have one effect.
- The shaders are written three times (GLSL, Core Image, WGSL). They share the constants and the hash listed in the engines' sources; changing one means changing all three in the same PR.
