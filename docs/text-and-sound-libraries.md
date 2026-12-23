# Fonts

How the font library behind the text tools works. Read [Editor tools](editor-tools.md) first.

Font (`text.font` 150) lists the bundled fonts (`FONT_CATALOG` in `core`) and the ones the user imported, with their own text as the sample. A bundled font is a TTF in `apps/mobile/modules/trimo-engine/fonts/`, named after its PostScript name, with its license next to it. Imported fonts are files the user owns: they live in `fonts/`, the list of them in `my-fonts.json`, and a project that uses one keeps it in `project.fonts`, so it travels in `.trimo` archives and transfers. Removing one from My fonts keeps its file while any project still uses it. Favorites are the brand kit's fonts.

On the web, imported files and their list (`fonts/library.json`) live in OPFS. A file is removed only when no project, checkpoint or template still names its font, and importing a project adds its fonts to My fonts. The engine (`packages/web-engine/src/text/fonts.ts`) loads a face only when a timeline uses it. Export waits for all of them before the first frame, and a missing one falls back to the system font.
