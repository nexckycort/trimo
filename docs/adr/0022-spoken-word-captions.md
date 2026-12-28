# 22. The spoken word of a caption is highlighted by splitting it for the engines

## Context

Captions that color each word as it is said need the time of every word, which the project threw away, and a text whose look changes while it is on screen. The engines draw a text once and keep the bitmap.

## Decision

- **Project.** A text can carry `highlight`, the color of the spoken word, and `wordStartsUs`, when each word starts, counted from the start of the text. Trimming, splitting and cutting the video keep the words on their sound. When the count does not match the words of the text (an imported subtitle, an older caption, an added word), the words share the caption by their length.
- **Engines.** `toEngineTimeline` turns a highlighted caption into one text per word, back to back and with the same `id`, each with a color span on its word. The engines already draw spans and hide texts by `id`, so `ENGINE_SCHEMA_VERSION` stays and the three of them look the same.
- **Cost.** Every word is a bitmap of its own, so an engine must draw captions when they are about to show and free them after, never all of them when the project opens.
- **Animations.** The entrance plays on the first piece and the exit on the last one, and the highlight waits for them. Loops and typewriter-style reveals need the whole text, so a caption that has one is not highlighted.
- **Project version.** `PROJECT_VERSION` goes to 7 with a migration that changes nothing else. An older app would drop both fields on its next save.
- **Styles.** The Captions tool offers `CAPTION_STYLES` as tiles. A style sets the whole look, and one with a `highlight` colors the spoken word. A color row changes it for every linked caption, and new captions keep that color.
