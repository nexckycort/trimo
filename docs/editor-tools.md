# Editor tools

The editor's bottom bar is built from a registry. A feature adds tools by declaring plain objects in its own folder; the shell (`apps/mobile/src/editor/tools/`) owns the toolbar, the panel sheet, selection switching and back navigation.

## Scopes

The bar shows the tools of one scope at a time:

| Scope | When |
| --- | --- |
| `root` | Nothing selected and no menu open: the categories (Edit, Audio, Text, Overlay, Filters, Add…). |
| `menu:<name>` | A root tool with `menu: 'menu:<name>'` was pressed, e.g. `menu:audio`, `menu:text`, `menu:filters`. |
| `clip`, `audio`, `text`, `overlay` | That kind of item is selected on the timeline or the preview. |
| `filter` | A filter segment on the filter lane is tapped. |
| `transition` | The button on a cut between two main clips is tapped. The id is the outgoing clip's (the transition lives on the clip it leads out of). |

A selection wins over a menu, and a menu over `root`. The back button (and Android back) closes the open panel first, then clears the selection, then closes the menu.

## Adding a tool

1. Declare it in your feature folder, in a `tools.ts` that exports an array:

   ```ts
   // src/editor/speed/tools.ts
   export const speedTools: Tool[] = [
     {
       id: 'clip.speed',
       label: strings.speed.title,
       symbol: { ios: 'gauge.with.dots.needle.67percent', android: 'speed', web: 'speed' },
       scope: 'clip',
       order: 200,
       panel: SpeedPanel,
     },
   ]
   ```

2. Register the array in `src/editor/tools/registry.ts`: one `import` line and one `...speedTools,` line, both in alphabetical order (not at the end), so parallel branches don't touch the same lines. The bar sorts by `order`, never by position in the file.

A tool is one of:

- **Action**: `onPress(context)` runs on press (async is fine, e.g. a picker). Use it for one-shot edits like Split or Delete.
- **Panel**: `panel: Component` opens in the shell's non-modal sheet, titled with `label` and closed with ✓, swipe-down or back. `snapPoints?: number[]` (sheet heights in dp, ascending) for a tall panel; omit it to fit the content.
- **Menu**: `menu: 'menu:<name>'` swaps the bar to the tools whose `scope` is that menu.

Optional fields:

- `isEnabled(state)`: pure, from `{ project, selection }`. It runs inside a store selector, so the button re-renders only when the result flips. Keep it cheap.
- `isVisible(state)`: pure, like `isEnabled`. The button is left out of the bar while it returns `false`. Two tools with the same `order` and opposite `isVisible` make a toggle that shows its state (a caption's Linked / Unlinked).
- `playheadRanges(state)`: pure, flat `[startUs, endUs, …]` pairs. The button is disabled while the playhead is outside all of them (Split on a clip edge). The check runs on the UI thread and reaches React only when it flips.
- `tone: 'destructive'` tints the button (Delete).
- `host: Component` is mounted by the shell for the whole editor session, for a tool's own modal UI (the text edit dialog, a camera screen). It must render `null` while closed and subscribe narrowly.

### `order` bands

Leave gaps so others can slot in. A phone shows five tools at a time and the rest scroll, so the first five of a scope are the ones the design puts there: Media, Audio, Text, Overlay and Filters at `root`; Split, Speed, Volume, Animation and Delete on a clip. Elsewhere Delete is `1000`.

A selection scope has no Back button: tapping outside the selection or the system back returns to `root`. Only a `menu:` scope shows Back.

| Scope | Taken today |
| --- | --- |
| `root` | Media 50, Audio 200, Text 300, Overlay 400, Filters 500, Background 520, Edit 550, Canvas 600, Social preview 650, Storyboard 670, Chapters 675, Record 850 |
| `clip` | Split 100, Speed 110, Volume 120, Animation 125, Delete 135, To overlay 145, Reverse 170, Freeze 190, Duplicate 210, Replace 230, Silences 240, Transcript 245, Snap cuts 250, Fade 310, Extract audio 320, Clean up 330, Filters 400, Effects 405, Adjust 410, HSL 415, Mask 420, Transform 500, Crop 510, Curve 520, Stabilize 530 |
| `audio` | Split 100, Speed 105, Volume 110, Fade 120, Delete 135, Duplicate 210, Clean up 320 |
| `text` | Link 40 (captions only), Templates 50, Edit 100, Duplicate 110 (web; mobile duplicates from the preview), Font 150, Words 160, Style 200, Animation 250, Curve 260, Delete 1000 |
| `transition` | Transition 100 |
| `filter` | Filter 100, Delete 1000 |
| `overlay` | Opacity 100, Volume 200, Replace 250, Back 300, Forward 310, Adjust 410, Cutout 415, Chroma key 420, Mask 430, Blend 440, Curve 450, Delete 1000 |
| `menu:audio` | Music 100, Sound effects 120, From video 150, Record voice 200, Beats 300, Mix 390 |
| `menu:text` | Add text 100, Captions 200, Caption lines 210, Stickers 300, Emoji 310, Brand 320, Brand kit 330 |
| `menu:filters` | Add filter 100, Clip filter 200 |

The mobile Transcript tool (`apps/mobile/src/editor/transcript/`, `clip.transcript` 245) uses the on-device speech recognizer (the same one as auto-captions) to cut selected words from a video clip. It needs Android 14+ for word timings. iOS reports exact word ends; on Android the end of a word is the start of the next one, and the last word of each recognizer result has no reliable end, so it stays visible but cannot be selected. Tap words to select them and touch and hold one to select the range from the last word tapped. English and Spanish filler suggestions follow the chosen language. The panel previews the duration from `planTranscriptCut` and applies `cutTranscript` in one undo step. Captions spanning the cut shorten. Audio clips and overlays starting inside a cut block it.

The Mask panel and its handles are described in [ADR 18](adr/0018-masks.md).

Font, Animations and Sound effects are described in [Fonts, text templates, text animations and sound effects](text-and-sound-libraries.md).

Suggested: clip timing 150–290 (speed, reverse, freeze, duplicate, replace), look 410–490 (adjust, chroma key, mask, blend), audio extras 310–390 (fades, extract audio), captions in `menu:text` 200, voice-over in `menu:audio` 200, canvas/transform at `root` 600, camera at `root` 850.

## `ToolContext`

`onPress` gets `ToolPressContext`: the context below plus a fresh `{ project, selection }` snapshot taken at press time. Panels and hosts call `useTool()` for the same context. Its value never changes, so reading it never re-renders.

| Member | What |
| --- | --- |
| `playheadUs` | `SharedValue<number>`: read with `.get()` in handlers; never subscribe to it in React. |
| `playing` | `SharedValue<boolean>`. |
| `previewRef` | The engine's `PreviewView` ref. |
| `play()`, `pause()`, `seek(timeUs)` | Playback control (pause before opening a picker or a camera). |
| `edit(change)` | Commits `(project) => project` to the undo history. Returning the same project is a no-op. |
| `select(selection \| null)` | Selects `{ scope, id }`, or clears it. |
| `openPanel(toolId)`, `closePanel()` | Opens any panel tool by id (e.g. root Filters selects the clip at the playhead, then opens `clip.filters`). |

Selector hooks in `tools/tool-context.tsx` re-render only when what they return changes:

- `useSelectedClip()`, `useSelectedAudioClip()`, `useSelectedText()`, `useSelectedOverlay()`: the selected item, or `undefined`.
- `useSelection()`: `{ scope, id } | null`.
- `useToolState((state) => …)`: anything else from `{ project, selection }`, compared shallowly. Return primitives or existing objects.

## Panel rules

- **Non-modal**: the preview and the main track stay visible and interactive while a panel is open; the user scrubs and the panel follows the playhead. Keep a panel short (about 170 dp with its header, so the main track stays uncovered); taller content goes behind `snapPoints` in a `ScrollView`. `coversTransport` lets it open over Undo.
- **Commit once per gesture**: call `edit()` on release (`Slider`'s `onValueCommit`, a button press), never on every move. Undo must step over a whole drag.
- **Live values through shared values**: while dragging, write a `SharedValue` (`Slider`'s `liveValue`, shown with `SliderValue`) instead of React state. No React render may happen per frame.
- **Preview while dragging**: a slider that changes the picture spreads `useLiveEdit(change)` onto `Slider`, with `change` a pure `(project, value) => project`. During the drag it writes a draft with `previewEdit`; only the preview re-renders to send it, and the next draft waits until the engine has drawn the last one, so a slow phone gets fewer updates instead of a queue. Release commits it as one step, a cancelled gesture drops it.
- **Read narrowly**: use the selector hooks; never `useEditor()` without a selector. A panel must not make the timeline, the preview or the toolbar re-render.
- Respect keyframes: a property that can be keyframed is written at the playhead (`setTransformAt`, `setTextPlacementAt`), like the Opacity panel.
- Pad the panel body with `Spacing.lg` horizontally and `Spacing.md` at the bottom; the sheet adds the grabber, the header and the bottom safe area.
- Haptics: the shell plays a light impact on every tool press. Use `Haptics.selectionAsync()` for discrete choices inside a panel; the kit's `Slider`, `Switch` and `ToggleGroup` already tick.

## UI kit

Build panels from `src/components/ui/` (shadcn APIs, implemented for React Native):

- `Button`, `ButtonText`, `ButtonIcon`: every button, icon buttons with `size='icon'`.
- `Slider` (`value`, `min`, `max`, `step`, `detent`, `origin`, `nudge`, `liveValue`, `onValueChange`, `onValueCommit`, `onValueCancel`; with `nudge`, a tap beside the thumb steps the value by that much instead of jumping to the tap) and `SliderValue` (`value`, `format`, a worklet like `formatPercent`).
- `Tabs`, `TabsList`, `TabsTrigger` + `TabsTriggerText`, `TabsContent`: sections inside a panel.
- `ToggleGroup type='single'`, `ToggleGroupItem`, `ToggleGroupItemText`, `ToggleGroupItemIcon`: one-of-n choices.
- `Switch`: on/off settings.
- `toast(message)` from `toast-store`: a short confirmation of a change the picture doesn't show (Linked / Unlinked). The editor mounts the `Toaster`.
- `Sheet` and its parts: the shell already wraps panels in one; use a modal `Sheet` only for a flow of its own.
- `Dialog`, `AlertDialog`, `Input`, `Label`, `DropdownMenu`: confirmations and text entry (render them from a tool `host`).
- Waiting on a picker or an import: wrap the promise in `busyWhile` (`src/lib/busy.ts`). The root layout shows the kit's `LoadingOverlay` until it settles; the pickers in `src/lib/media-import.ts` already do.

## Strings

Every label lives in `packages/i18n/src/en.ts` and `packages/i18n/src/es.ts` (typed by `Strings`, so a missing Spanish key fails the typecheck). Add a section for your feature (`speed: { … }`) next to the closest existing one rather than at the end of the file, and reuse `common` (`delete`, `done`, `back`) and existing keys before adding new ones. Tool labels are one short word where possible: they sit under a 22 dp icon in a 64 dp cell.

## Web editor

`apps/web/src/editor/tools/` mirrors this registry with the same scopes, `order` bands, `isEnabled` rules and core operations, so a tool behaves the same on both platforms. What differs is the desktop shell:

- The bar is the left **Tools** column; a panel opens in the right **Inspector** instead of a sheet, and pressing the tool again closes it.
- `icon` is a Material Symbols component (`~icons/material-symbols/<name>`) instead of `symbol`.
- `shortcut?: HotkeyChord[]` binds keys while the tool's scope is shown, written like `'S'`, `'Shift+F'` or `'Delete'` (`Mod` is ⌘ on a Mac and Ctrl elsewhere). Shortcuts run through [TanStack Hotkeys](https://tanstack.com/hotkeys): don't add `keydown` listeners for them. Tools register in the `tools` scope (`tools/tool-hotkeys.tsx`), which wins over playback and the timeline (`use-transport-keys.ts`) when both bind a key; a disabled tool leaves the key to them. Pass `EDITOR_HOTKEYS` (`editor/hotkeys.ts`) so a hotkey skips inputs and open dialogs. Escape steps back (panel, then selection, then menu), and Ctrl/⌘+Z undoes. A focused timeline handles its own keys first; anywhere else in the editor the shell registers the `editor/timeline/keys.ts` hotkeys (split `S`, split-and-delete-back `Shift+S`, split-and-delete-forward `Ctrl/⌘+Shift+S`, copy `Ctrl/⌘+C`, cut `Ctrl/⌘+X`, paste `Ctrl/⌘+V`, select all `Ctrl/⌘+A`, delete, zoom, arrows) to the timeline, skipping inputs and open dialogs.
- Reverse runs `createReversedMedia` from `@trimo/web-engine` through `editor/derived-jobs.ts`, which tracks a job's progress by item id and cancels it; leaving the editor cancels every job. Reverse shows its progress in a toast with Cancel; Cutout shows it in its Inspector panel, and offers itself the first time the panel opens on an overlay. The engine reuses a reversed file or matte that already exists in OPFS.
- Imports land in the **media bin** (`media/media-bin.tsx`), the strip above the timeline: `importMedia` stores the files in OPFS and the assets in the project without creating clips (`addAssets`), the strip lists assets no clip uses (`binAssets`), and each item is dragged onto the timeline, added with `+`, or added all at once. Clicking an item previews it in the viewer before it is added (`editor/source-monitor.ts`): the preview engine plays a one-clip timeline built from the asset (`media/source-preview.ts`) with its own play, scrub and time, so the project, its history and the playhead stay untouched. Escape, the close button, clicking the item again, adding the item or any timeline seek, selection or playback returns to the project. Removing from the bin forgets the asset and deletes its files only when no other project uses them. A project therefore keeps unused assets across saves; nothing prunes them on open.
- `onPress` gets `ToolPressContext`: `{ project, selection }`, `playheadUs` read at press time, `edit`, `select`, `openPanel`, `closePanel` and `pause`.
- Panels use `edit` for discrete changes. Pass a pure edit to `LiveSlider` for slider gestures. The slider previews a draft during a drag and commits once on release. The preview and timeline can read it through `useLiveProject()`. Escape discards the draft and closes the panel. With `nudge`, a click on the track beside the thumb commits one step of that size toward the click instead of jumping to it.
- Strings shared with mobile (`common`, `editor`, `timing`, `audio`) live in `packages/i18n/src/en-editing.ts` and `es-editing.ts`; web-only ones go in `en-web-tools.ts` and `es-web-tools.ts`.
- The visual tools' strings shared with mobile (`transitions`, `clipAnimation`, `stickers`, `overlay`, `canvas`, `framing`, `keyframes`, `filters`, `effects`, `look`) live in `en-visual.ts` and `es-visual.ts`.
- The storyboard's strings, shared with mobile, live in `en-storyboard.ts` and `es-storyboard.ts`. Both apps keep the plan in `<id>.storyboard` next to the project file.
- `editor/preview/transform-box.tsx` sits over the preview: a click selects what is under the pointer (`preview-hit.ts`), dragging moves the selected clip, overlay or text with center guides, its corner handle resizes and rotates it, and the arrow keys nudge it. It never re-renders React during a drag: it draws the box from the store in an animation frame, writes the draft with `previewEdit` and commits once on release.
- The timeline draws a button in the middle of every cut that can hold a transition, like mobile. Clicking it selects the transition (scope `transition`) and opens its panel, clicking it again clears the selection, and Delete removes the transition. Next to a selected clip the buttons are hidden so its trim handles stay free; above and below a button the clip edges still trim.
- While the Crop panel is open, `framing/crop-box.tsx` replaces the transform box: the preview shows the selected clip uncropped (`showUncropped`, as on mobile) with the crop window over it. Dragging an edge, a corner or the middle previews the crop as a draft and commits once on release, keeping the panel's aspect ratio.
- Dragging a text past the margins shows the safe-area frame (`TEXT_SAFE_AREA` in `core`, shared with mobile) on the preview until the drag ends. Clicking a keyframe diamond of the selected clip, overlay or text on the timeline moves the playhead to it, as a tap does on mobile; a press that turns into a drag still moves or trims the item.
- Record (`record/`) opens the camera in a dialog and inserts the take at the playhead, like mobile's Record tool. `camera-capture.ts` encodes the camera and microphone with WebCodecs through Mediabunny's `MediaStream` sources straight into an OPFS file (platform codecs only, [ADR 7](adr/0007-web-engine.md)), so a long take never sits in memory. A blocked camera, a missing one and a busy one each get their own notice with a retry; without a microphone it records silent video and says so. The timer, grid, light, quality and teleprompter of the mobile recorder aren't ported.
- Pick-one option lists (filters, effects, transitions, masks) use `OptionGrid` and `OptionTile` from the UI kit. A panel that shows a value at the playhead, such as a keyframed opacity, reads it with `useAtPlayhead`, which re-renders only when that value changes.
- Shared text and caption strings live in `en-text.ts` and `es-text.ts`. Web-only strings live in `en-web-text.ts` and `es-web-text.ts`.
- Caption lines includes Find & replace and Shift timing on both platforms. The batch strings live under `captions.batch` in `en-text.ts` and `es-text.ts`. On mobile the panel has three tabs: Text lists the lines (a tap moves the playhead to a line, a second tap edits it), and Style and Animation reuse the text controls, which apply to every linked caption.
- Add text opens the Inspector with the text field and templates.
- Chapters (`chapters/`, order 675) stores fixed timestamps in an OPFS sidecar at `projects/<id>.chapters`. Duplicating a project copies its chapters, and deleting it removes them. Chapters stay outside undo history and `.trimo` archives. The Inspector panel hosts the edit and delete dialogs, downloads a `.txt` file with millisecond timestamps and copies YouTube timestamps to the clipboard.
- Auto-captions run Whisper base (`onnx-community/whisper-base_timestamped`, MIT) with `@huggingface/transformers` in `captions/whisper.worker.ts`: WebGPU when the browser has an adapter (about 210 MB: fp32 encoder, q4 decoder), WebAssembly otherwise (about 80 MB, q8). The model downloads only when the user asks and stays in Cache Storage; the worker decodes the clips' audio with Mediabunny and resamples it to 16 kHz mono. ONNX Runtime loads its wasm from jsDelivr: `vite.config.ts` resolves the `onnxruntime-web-use-extern-wasm` condition so the 26 MB file isn't bundled (Cloudflare Pages caps a file at 25 MiB).
- Caption imports accept up to 1 MiB and 5,000 cues. Closing the Captions inspector cancels its transcription or download.
- Transcript (`transcript/`) uses the local Whisper worker to cut selected words from a video clip. Words without a reliable end are shown but not selectable. English and Spanish filler suggestions also work with automatic language detection. The panel previews the duration from `planTranscriptCut` and applies `cutTranscript` in one undo step. Captions over the cut shorten. Audio clips and overlays starting inside a cut block it. [Kept words](recognized-speech.md).
- Silences and Snap cuts (`rough-cut/`) are clip panels on both platforms. Silences measures the source audio once into 10 ms energy windows (a worker with Mediabunny on the web; the `measureAudioEnergy` engine method on mobile, MediaCodec on Android and AVAssetReader on iOS) and `silencesInSource` from `core` turns them into ranges, so the sliders re-preview without decoding again. Applying calls `removeSilences` or `snapCutsToBeats` through `edit`, one undo step each.
