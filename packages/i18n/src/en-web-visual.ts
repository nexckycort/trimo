export const enWebVisual = {
  hsl: {
    title: 'HSL',
    band: 'Color range',
    hue: 'Hue',
    saturation: 'Saturation',
    lightness: 'Lightness',
    bands: {
      red: 'Red',
      orange: 'Orange',
      yellow: 'Yellow',
      green: 'Green',
      cyan: 'Cyan',
      blue: 'Blue',
      purple: 'Purple',
      magenta: 'Magenta',
    },
    presets: { coast: 'Coast', sunset: 'Sunset', monoRed: 'Red only' },
    hint: 'Pick a color or try a preset. Each swatch shows the original on the left and the result on the right.',
    apply: 'Apply HSL',
    resetBand: 'Clear range',
    discard: 'Discard changes',
    remove: 'Remove HSL',
    before: 'Show before',
    after: 'Show after',
    replace:
      'Applying HSL replaces the clip’s current filter or LUT and keeps its adjustments.',
    saveHint:
      'Saved as a reusable LUT in this project. Applying sets LUT strength to 100%.',
    preview: 'Preview only. Apply to include in your export.',
    original: 'Showing the saved clip.',
    loading: 'Preparing colors…',
    saving: 'Saving colors…',
    saved: 'HSL applied',
    failed: 'Could not prepare these colors. Change a setting to try again.',
  },
  webVisual: {
    positionX: 'Position X',
    positionY: 'Position Y',
    scale: 'Scale',
    rotation: 'Rotation',
    previewEditor:
      'Preview. Click an item to select it, drag it to move it, drag its corner to resize and rotate it, and use the arrow keys to nudge it.',
    customColor: 'Custom color',
    copyPresetLink: 'Copy share link',
    presetLinkCopied: 'Link copied. Anyone with Trimo can add this filter.',
    importPresetLink: 'Add from a link',
    presetLink: 'Filter link',
    filterBrowser: 'Filter categories',
  },
}

export type WebVisualStrings = typeof enWebVisual
