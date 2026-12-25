# 18. Masks are placed in core and drawn by every engine

## Decision

A mask is a property of a main clip or an overlay: `mask: { shape, feather, invert, x?, y?, width?, height?, rotation? } | null`. On a main clip it uncovers the project background, color or blur.

- **Placement.** `x` and `y` are the center, from 0 to 1 across the item's visible frame: what is left after the crop, as shown after a flip. `width` and `height` multiply the shape's own size (1 is the size masks always had) and `rotation` is in degrees, clockwise. A missing field takes the value every mask had before it could move, so saved masks draw the same. Because the frame moves with the item, the mask follows its transform, keyframes and animations.
- **Lines.** `linear` keeps one side of an edge (the top one without a rotation) and `mirror` keeps a band whose thickness is `height`. Their feather spans half the frame at 1, measured across the edge; the other shapes keep a feather relative to their own size.
- **One place does the geometry.** `engineMask` in `core` folds the placement, crop and flips into two rows that take a point of the upright source picture to the shape's own space, plus the ramp and extents. Engines only multiply, measure the distance to a shape and apply `smoothstep`, so placement cannot differ between platforms. `ENGINE_SCHEMA_VERSION` is 13.
- **Where it is drawn.** Main clips: in the framing pass, after the look and before effects, transitions and overlays, so the blurred backdrop is made from the unmasked picture. Android compiles a masked variant of the framing shader only for clips with a mask; iOS adds one color kernel; the web tests one uniform. Overlays: at the end of their look, as before.
- **Flipping** a clip mirrors its mask, so it stays over the same subject.
- **Project version.** `PROJECT_VERSION` goes to 4 with a migration that changes nothing else. A version 3 app would read an unknown shape as a damaged file and would silently drop a clip's mask on its next save; with the bump it says the project comes from a newer version.

## Consequences

- iOS no longer bakes masks into 1024 px bitmaps, so moving one costs no CPU per step and a long feather has no 8-bit banding.
- Turning a mask on or off rebuilds the Android composition, like any effect. Moving, resizing or feathering one does not.
- `packages/core/fixtures/masks/cases.json` pins the outline of every shape. Core checks it is current, and CI runs the iOS kernels against it on macOS (`ios/Tests/main.swift`). The web golden frames compare the compositor with a separate reference.
- Changing the crop keeps the mask at the same place of the visible frame, not of the picture.

## Handles

The Mask panel works on clips and overlays. While it is open on an item with a mask, `look/mask-box.tsx` replaces the transform box on mobile: dragging moves the mask, its handles set the width, height, feather and rotation, and a pinch or twist resizes or turns it. The drag runs on the UI thread, previews a draft and commits once on release. `mask-geometry.ts` turns the mask of `core` into preview points through the transform of the item.

The web has the same handles in `look/mask-box.tsx`, with the arrow keys to nudge the mask and Escape to drop a drag. Its geometry (`mask-box-math.ts`) is a second copy because the mobile one is made of worklets, which can't live in `core`.
