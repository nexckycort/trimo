# 19. A text block is a set of texts that share an id

## Context

Composite templates combine two or three texts, boxes and small decorations into one design. The user handles the design as one thing, but every text in it stays editable. It has to run on low-end phones, in three engines.

## Decision

- **Model.** A block is every `TextOverlay` with the same `block` id. There is no block record: the members stay in `project.texts`, in drawing order, so text animations, loops, word styles, keyframes, fonts and export work on them unchanged.
- **Rigid in time.** All members share `startUs` and `endUs`. `moveText`, `trimText`, `splitText`, `duplicateText` and `deleteText` act on the whole block, whichever member they are given.
- **Rigid in space.** `placeTextBlock` works out how the given text moved, scaled and turned at the playhead and applies the same change to every member around it. Offsets are corrected for the canvas aspect. It stops where the first member reaches a limit. Words that take more or fewer lines after a change of words, size or font are the one thing that moves the layers apart: those above and below shift by the height the lines gained (`text-block-reflow.ts`), and shift back when it is lost. A block that no longer fits with its new lines settles on a size that does. A turn that would push a member off the canvas moves the whole block back inside, and shrinks it if it no longer fits, at its base position and at every keyframe (`insideCanvas`): positions outside 0–1 are not a valid project. Keyframes are added, removed and eased on every member at once, and interpolation is linear in each, so a block also stays rigid between keyframes.
- **Per text.** Words, font, color, stroke, box, word styles and animations belong to one text. So does the size set from its style panel, which scales all of its keyframes.
- **In core, not in the apps.** The operations are block-aware, so the agent, mobile and web share them, and each one is a single undo step. `ungroupText` removes the id; a layer keeps the size it had, even one a loose text could not reach (`textSizeRange`).
- **Decorations are glyphs.** Stars, tape, notes, brackets and underlines are characters of a small font we draw ourselves (`TrimoDecorations-Regular`, 11 KB, private use codepoints). A decoration is a `TextOverlay` in that font, so it takes a color, stroke, shadow and animation, is drawn at its final size by the text path of each engine, and needs no decoder, bitmap or engine change. The outlines are code (`packages/core/src/decoration-font`) and a test checks that the font in the repository is the one they build. Glyph order is part of the project format: new ones go at the end.
- **Sample words.** `sample` marks words that came with a template. Editing them removes the mark, which is how applying another template tells the user's words from its own.
- **On the preview.** A block has one box around all its layers (`textBlockFrame`, measured from font averages in `text-metrics.ts`) with the rotation of the selected text, and a dashed one around that text. A click inside picks the text under it before the decoration, so words stay reachable. On the phone a second tap on the selected words opens them for editing. While a block is selected there, the editor draws each layer from its own image and carries them together through a gesture, as it does for a single text.
- **Timeline.** A block takes one row and shows one item, led by its first text (`timelineTexts`).

## Alternatives

- **A block object with children** would need its own path in every operation, in the three engines, the agent and the undo history.
- **Vector layers in the engine timeline** would need a path renderer and cache on each platform for what the text renderers already do.
- **PNG stickers** are overlays: each one costs a decoder or bitmap, blurs when scaled and can't be recolored.

## Consequences

- Each member costs one text lane on Android, so designs stay at five layers or fewer.
- `PROJECT_VERSION` is 5. An older app would drop `block` on its next save and leave loose layers.
- A tool that edits `project.texts` directly must keep the members of a block on the same times.
- FCPXML export skips decorations: other editors don't have the font.
