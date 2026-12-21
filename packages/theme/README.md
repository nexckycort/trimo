# @trimo/theme

The `light`, `dark` and `media` color palettes, the spacing scale and the corner radii. Pure TypeScript, and the only place in the repo where colors are defined ([ADR 6](../../docs/adr/0006-themes.md)).

- **Mobile** reads colors with `useColors()` or `createStyles((colors) => …)`.
- **Web** turns the palettes into shadcn's CSS variables (`apps/web/src/theme`) and uses them through the Tailwind color utilities.
- `media` holds the colors drawn over video, like the preview frame, guides and scrims, which stay the same in both themes. `TEXT_COLORS` are the preset colors for text.

Never write a color literal in an app: add a token here and use it on both platforms.

## Checks

```sh
cd packages/theme
bun run typecheck
```
