# 20. Clips can be centered outside the canvas

## Decision

The `x` and `y` of a transform go from -4 to 5 instead of 0 to 1. A template can then start on a photo zoomed into one of its corners, whose center is far outside the canvas, and zoom out to the whole photo.

- **Gestures and sliders** still keep the center inside the canvas.
- **Engines** already placed main clips anywhere, so `ENGINE_SCHEMA_VERSION` stays. Android can only anchor an overlay inside the canvas, so templates keep overlay centers there.
- **Project version.** `PROJECT_VERSION` goes to 6 with a migration that changes nothing else. A version 5 app would read such a project as damaged; with the bump it says the project comes from a newer version.
- **Nested photos.** The template keeps one slot per photo. The smaller copies are overlays with ids that start with `nested-`, and `syncNestedPhotos` rebuilds them from the slots after every edit in the template editor.
