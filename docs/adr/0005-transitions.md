# 5. Transitions overlap the clips they join

## Decision

A transition lives on the main clip it leads **out of**: `Clip.transition = { kind, durationUs } | null` joins clip `i` to clip `i + 1`. The two clips **overlap** by the transition's duration (as in CapCut): clip `i + 1` starts `durationUs` before clip `i` ends, so the project gets shorter by the sum of its transitions. `layoutClips` and `projectDurationUs` apply the overlap; everything that reads positions from them follows.

- The stored duration is what the user asked for. The applied duration (`PlacedClip.transitionUs`, `transitionDurationUs`) is clamped every time the layout runs: at least 100 ms and at most half of each neighbour's timeline duration, or 0 when that is impossible or the clip is last. Two transitions on one clip can therefore never overlap each other, and a trim or a speed change never needs to rewrite them.
- `setTransition` clamps the stored value to the same bounds and the 2 s maximum. Splitting keeps the transition on the tail, deleting a clip drops the transitions into and out of it, a freeze frame never starts one, and moving a clip carries its transition with it.
- Texts, overlays and audio keep absolute times; keyframes stay relative to their clip's start, which the overlap moves with the clip.
- `toEngineTimeline` sends each segment at its overlapped `startUs` with the applied `transition` on the outgoing segment.

Kinds: `fade` goes through black, `dissolve` crossfades, `slideLeft`/`slideRight`/`slideUp` push the outgoing clip out as the incoming one comes in, `zoomIn` magnifies the outgoing clip while crossfading, `zoomOut` settles the incoming clip from 2× while crossfading, `wipe` reveals the incoming clip from the left with a soft edge, `blur` crossfades while the outgoing clip blurs out and the incoming one sharpens, `zoomBlur` does both the zoom in and the blur on the outgoing clip and the zoom out and the sharpening on the incoming one, `slideDown` pushes like the other slides, `flash` goes through white, `spin` turns both clips half a turn clockwise while they shrink and crossfade, and `glitch` cuts halfway while horizontal bands jump sideways and the red and blue channels split (3 taps). Audio crossfades linearly across the overlap.

## How the engines render it

- **Android**: one sequence can't overlap two items, so a project with transitions splits the main track into an A/B roll (even clips on A, odd on B, gaps between) and composites them with the multi-input graph that overlays already use. Per-frame `OverlaySettings` for each transition are built ahead into `SettingsTrack`s; wipe, blur, zoom blur, flash and glitch add a small per-item shader only to the clips that need it, and flash and glitch cut the top lane at the middle, where both clips look the same. Without transitions the single-sequence path is unchanged.
- **iOS**: alternate clips go to two composition tracks with overlapping time ranges; the instruction covering an overlap requires both tracks and blends the two framed clips in the custom compositor.
- **Web**: during an overlap the worker decodes both clips from two streams, frames each into its own texture and blends them in one WGSL pass, in preview and export ([web compositor](../perf/web-engine-compose.md)).

## Consequences

- During an overlap two clips decode at once. That is the cost of every transition on a low-end phone, so transitions are capped at 2 s and the preview plays proxies (ADR 3).
- Adding the first transition on Android switches the preview to the multi-input player, which rebuilds it once.
