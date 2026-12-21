# 6. Themes

## Decision

Every color lives in `packages/theme/src/index.ts` (`@trimo/theme`), a pure TypeScript package any app can import: a `dark` and a `light` palette with the same semantic tokens (`background`, `foreground`, `card`, `muted`, `primary`, `border`, the timeline lanes, …) and `media`, the colors drawn over video that don't change with the theme. Changing a color or adding a theme means editing only that file.

`primary` is the lime fill of the main action in both themes and always carries `primaryForeground` on top. Where the accent is drawn as text, an icon, a border or a thin bar on the page itself, use `tint`: lime on the dark theme, a dark lime on the light one, where lime on white can't be read. Text over a scrim or over video takes `media.foreground`, never `primaryForeground`.

The UI font is Geist and the display font, for covers and titles only, is Anton. Mobile bundles both with the `expo-font` config plugin; `createStyles` gives Geist to every style that sets a `fontSize` or a `fontWeight`, and `fontFamily` in `src/theme/fonts.ts` names them for the rest. The web loads Geist from `public/fonts`.

On the web, a Tailwind plugin (`apps/web/src/theme/tailwind-plugin.ts`) turns the palettes into the CSS variables shadcn/ui reads and into Tailwind colors at build time. The dark palette applies under `prefers-color-scheme: dark` before any script runs; the saved preference (`trimo.theme` in `localStorage`) then sets `.light` or `.dark` on `<html>`.

The root layout reads `useColorScheme()` once and passes the theme name down through `ThemeContext` (one subscription for the whole app). Components read the active palette with `useColors()`, and build their styles with `createStyles((colors) => ({ … }))`, which creates one `StyleSheet` per theme when the module loads and returns the active one. Skia paints are created per theme with `useMemo` on the palette (`useTimelinePaints`).

The preference (System, Light, Dark) is saved in `theme.txt` and applied with `Appearance.setColorScheme`, so `useColorScheme()` is the only source of truth, and native UI (alerts, keyboards, sheets, the status bar) follows it too.

## Why

- Shadcn-style tokens in one file keep the light and dark designs in sync: a component never picks a color, only a role.
- Switching is a single React update of the components that use colors; nothing re-renders while the theme stays the same, so playback, scroll and drags are untouched. Styles and paints are never created per render or per frame.
- `react-native-unistyles` switches themes without re-renders, but it's a native module (a rebuild and a config plugin) to save one re-render on an action users take once. Reloading the app on change (like the language) is simpler but loses the screen the user is on and can't follow the system scheme live.

## Consequences

- The `trimo-colors/no-hard-coded-colors` lint rule rejects color literals outside the palette source, `packages/theme/src/index.ts`. Content colors (text and filter swatches, chroma keys, canvas backgrounds, brand colors) are allowed per file in `apps/mobile/oxlint.config.ts`.
- The preview stage around the video follows the theme (`background`), so the editor reads as one surface; the video frame keeps the project's own canvas color. Handles drawn over the video stay white with a dark shadow (`media`), which reads on footage and on either stage. The camera stays dark in both themes: it's a viewfinder, wrapped in `ThemeScope name='dark'`.
- `userInterfaceStyle` is `automatic`, which needs a native rebuild.
