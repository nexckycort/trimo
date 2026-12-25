# Fonts, text templates, text animations and sound effects

How the libraries behind the text and audio tools work. Read [Editor tools](editor-tools.md) first.

## Fonts

Font (`text.font` 150) lists the bundled fonts (`FONT_CATALOG` in `core`) and the ones the user imported, with their own text as the sample. A bundled font is a TTF in `apps/mobile/modules/trimo-engine/fonts/`, named after its PostScript name, with its license next to it. Imported fonts are files the user owns: they live in `fonts/`, the list of them in `my-fonts.json`, and a project that uses one keeps it in `project.fonts`, so it travels in `.trimo` archives and transfers. Removing one from My fonts keeps its file while any project still uses it. Favorites are the brand kit's fonts.

On the web, imported files and their list (`fonts/library.json`) live in OPFS. A file is removed only when no project, checkpoint or template still names its font, and importing a project adds its fonts to My fonts. The engine (`packages/web-engine/src/text/fonts.ts`) loads a face only when a timeline uses it. Export waits for all of them before the first frame, and a missing one falls back to the system font.

## Text background

`background` turns a text's box on. Without `box` it is the classic one: black at 55 %, with corners of a quarter of the font size. `box` gives it a solid color, a corner radius (in font sizes) and `lines`, which draws one box per line instead of one around everything. The boxes of a text are filled as one shape, so they never show darker where they meet. The Style panel sets the color and `lines` on both apps; turning the background off forgets the box.

## Text templates

Templates (`text.templates` 50) has three tabs: All (the built-in styles, `TEXT_TEMPLATES` in `core`), Favorites and My templates. Saving a text as a template keeps its font, color, background, stroke, shadow, alignment, size at the playhead, rotation and animations. It never keeps the words, timing, position, keyframes or word styles (they belong to specific letters). Applying one restyles the selected text, or every linked caption, in one undo step; on a text with keyframes the size is written at the playhead, like the Style panel does. A template whose imported font is gone applies the system font.

### Text designs

A design is a built-in template of two or three texts and up to three decorations that becomes one block ([ADR 19](adr/0019-text-blocks.md)). They live in `packages/core/src/text-designs/`, one file per category, bundled with the app and drawn only with bundled fonts and our own decoration font. Names and sample words are in `packages/i18n/src/{en,es}-text-designs.ts`, one list of words per design in the order of its texts.

- Positions and sizes are fractions of the canvas height, measured from the center of the design, so a design keeps its proportions on any canvas. It is shrunk on a canvas too narrow for it.
- Applying one (`applyTextBlock`) keeps the time, the motion and the place of what was selected. The words the user wrote go to the slot with the same number; words without a slot go to a slot that still has sample words, or join the last one on a new line. Nothing is dropped. Captions are left alone.
- A design has at most five layers. A test checks that, the fonts and that it fits a portrait video.

In the panel, All starts with a row of chips: the single-text styles and one per category. Favorites holds both kinds, and My templates also saves whole blocks. A style applied to a block changes only the selected text. The tiles are static text drawn by the system at a small size (`block-sample.tsx`), so opening the panel decodes and animates nothing.

To add one, append it to its category, add its name and words in both languages, and look at it on light and dark footage.

`text-templates.json` is at version 2. A saved template holds either one `text` layer (a style, as in version 1) or the `blockText` and `decoration` layers of a block, with their words, places and boxes. Saving a block keeps its words as sample words.

Saved templates and favorites live on the device in `text-templates.json`, outside projects (`text-template-library.ts` in `core`). A template is a list of layers tagged by `kind`; today it is always one `text` layer. Adding a kind means bumping `TEXT_TEMPLATE_LIBRARY_VERSION` and migrating the older version. A file from a newer version is reported and never written. A damaged one is left alone until the user starts over, which renames it to `text-templates-<time>.damaged`.

On the web the file is in OPFS, and tabs take turns writing it with a lock. The Edit panel shows the same three tabs.

## Text animations

Animations (`text.animation` 250) has three tabs that combine: In, Out and Loop. The loop only runs between the other two and eases in and out of them. Every engine reads the same formulas, pinned by `packages/core/fixtures/text-animation/cases.json`; changing one means updating `core`, the mobile worklet, Kotlin, Swift and the web engine, then regenerating the fixture. A selected text is drawn by the editor while it is being edited and by the engine while it plays or this panel is open (`editor/text/engine-text-store.ts`), so the effects the editor can't draw are always the real ones.

On the web, blur uses up to 16 cached rasters per text and glow one halo raster; wave, reveal and the blinking cursor are computed in the text shader. A loop or a cursor keeps the preview redrawing. `bun run golden:text` in `packages/web-engine` covers the effects on a machine with a GPU.

## Sound effects

Sound effects (`audio.sounds` 120) come from `SOUND_EFFECTS` in `core`; the files and their credits are in `apps/mobile/assets/sounds/`. Adding one copies it to the media library and puts an ordinary audio clip at the playhead.

On the web, adding one copies it to `media/sound-<id>.m4a` in OPFS. Favorites are a browser preference. The agent commands don't list the library.
