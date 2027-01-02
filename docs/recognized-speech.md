# Recognized speech

Captions and the Transcript tool keep the words they recognize, on both platforms, in `proxies/<assetId>.v1.speech`. The rules are in `packages/core/src/speech-runs.ts`; each app reads and writes the file in `src/editor/captions/speech-store.ts`.

- A run is reused when the media file, the recognizer (model and device on the web, system version on mobile) and the language are the same.
- A clip that is part of a recognized range gets that range's words, so cutting words or silences doesn't start the recognizer again. A word belongs to the clip where it starts, and its end is clamped to that clip. Text without word times (Android 13) is only reused for the same range.
- Captions listen to every video clip with sound, at any speed, and to audio marked as voice, such as the audio extracted from a clip. The recognizer always hears the media at its own speed, and the word times are then moved to the clip's speed. Reversed clips and music are left out.
- On Android the audio reaches the recognizer at 4x real time. All at once it skips whole phrases.
- On Android, captions and the transcript keep separate runs. The engine ends the last word of each result differently for each (`exactWordEnds`), and one can't be worked out from the other because the result doesn't say where the audio chunk ended. The web and iOS share one run.
- "Transcribe again" on a transcript that is still valid always runs the recognizer and replaces the saved words; on mobile it forgets every run of that media. "Generate again" in Captions reuses them, since it is how a new layout or a cut reaches the captions.
- Failed, cancelled and empty runs are not kept. A damaged file, or one that belongs to other media, is ignored and replaced.
- Each file keeps the newest runs up to 20,000 words and is deleted with its media. Losing it only costs another run.
