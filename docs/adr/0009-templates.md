# 9. Templates are separate files holding a frozen project

## Decision

A template is a finished project the user can reuse by swapping its media. The typical case is a recurring intro: made once, then reused with new videos every time.

- A template lives in its own file, `templates/<id>.json` next to `projects/`, with its own `version` (`TEMPLATE_VERSION`): `{ version, id, name, createdAt, project }`. `project` is a complete project file, decoded with the same migrations as a project (`decodeProjectRecord`), so a `PROJECT_VERSION` bump upgrades templates for free and `Project` itself does not change. A newer template or a newer project inside one is reported, never dropped.
- Saving a template (`createTemplate`) copies the whole project: texts, filters, adjustments, LUTs, transitions, clip animations, keyframes, transforms, overlays and music. Its name is generated from the project's (`Plantilla · <name>`, numbered by `uniqueName` when taken); the user can rename or delete it from the Plantillas section on home. The cover is the first slot's frame, made with the same thumbnail cache as project covers.
- The slots are the main-track clips in order (`templateSlots`). A slot keeps its timeline duration, position, speed, effects and transition; only its media and in point change.
  - `fillSlot` puts a photo (always fits, played at speed 1) or a video at least as long as the slot reads from the source (`slotFit` says `tooShort` otherwise). Looping or freezing short media is out of scope.
  - `setSlotStart` moves the in point and keeps the length (the Trim action).
  - `swapSlots` trades the media of two slots, with the part each one plays; the slots stay where they are, as long as they were. Holding a slot and dragging it onto another does this, before and after making the project.
  - A reversed clip loses its reversal when its media is replaced: the reversed file belongs to the old media.
- Music slots are the audio clips (`audioSlots`). `fillAudioSlot` keeps the start and length and needs a song at least that long; `restoreAudioSlot` brings back the template's original. Texts change only their content (`styleText` with `text`).
- Using a template (`projectFromTemplate`) creates a new project, so the template stays reusable. Picks fill the slots in order; a slot the user leaves empty keeps the template's media (an intro's logo stays put). Every pick must fit its slot.
- A project made from a template is marked by a sidecar, `projects/<id>.template`, holding the template's id. Home opens such a project in the template editor, which only offers Replace, Trim and Volume per slot, the music and the texts. Deleting the project deletes the sidecar with it, like `.session` and `.history`.
- Templates are local to the device in v1: no sharing or import.
- On mobile, what the user picked for a template is kept in `templates/<id>.picks` until the project is made, so leaving never loses it: opening the template again skips the picker. Projects made from templates are also listed at the top of Templates.
- The web editor supports templates too, with the same file format and the same rules: `templates/<id>.json` and the `projects/<id>.template` sidecar live in the browser's origin-private file system (OPFS) next to the projects, and media is referenced the same way projects reference it. The shared logic (slots, fitting picks, filling) lives in `core`, so a template behaves the same on both platforms.

### Built-in templates

The mobile app also ships templates of its own, in `packages/core/src/built-in-templates/`. The first one is the year-end recap (`yearEndTemplate`): 34 slots in 31 seconds, cut to a 120 BPM track.

- A built-in template is an ordinary `Template` built in memory from the app's language, never a file in `templates/`, so it can't be renamed or deleted. Its poster and its music are copied to `media/` when it is opened. `loadTemplate` resolves its id like any other, so the sidecar and restoring the original music work unchanged.
- The user may pick fewer items than slots: `spreadPicks` repeats them in order and closes with the videos when there are any, and `arrangePicks` starts a repeated video at a different moment each time.
- Dragging the preview moves that crop (`panCrop`), so a horizontal video shows the part the user wants instead of its center. The crop travels with the video when two slots are swapped (`swapCoveredSlots`).
- Every pick is cropped to the canvas (`coverSlot`), and a test checks that no camera move uncovers an edge.
- It uses keyframes, clip effects and texts, never overlays or transitions: on Android those two switch the preview to the layered composition, which low-end phones play with fewer frames to spare. At most seven texts show at once, what one `OverlayEffect` draws in a pass. A test checks both.
- The words are editable like in any template. There is no Trimo mark in the template: the watermark and the ending are export options, off by default.

## Why

- A separate file avoids a `PROJECT_VERSION` bump and a migration: nothing in `Project` changes, and the template's project reuses the project decoder, so it can never drift from it.
- The lock is a property of the screen, not of the data. The template editor simply has no tool that changes timing, order, cuts or effects; the full editor stays available for regular projects.
- Leaving a slot unfilled keeps the flow short for the main use case: the user swaps the one video that changes and keeps the rest.

## Consequences

- Media is shared by reference between projects and templates. Before deleting a media file (deleting a project or a template, or pruning a project's unused assets), the app checks every project and template file for its id (`lib/library.ts` on mobile, `projects/project-storage.ts` on the web), so a template keeps its media after its source project is deleted, and the other way round.
- A template is as large on disk as the media it references; deleting the template frees what no project uses.
- Templates show on mobile and on the web; the built-in ones only on mobile for now. Because the file format is identical, a template file moves between platforms unchanged once sharing exists.
