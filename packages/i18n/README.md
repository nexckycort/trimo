# @trimo/i18n

The Spanish (`es`) and English (`en`) strings and the language list. Pure TypeScript.

## Entry points

- `@trimo/i18n`: the strings the mobile app uses, plus `LANGUAGES` and `LANGUAGE_NAMES`.
- `@trimo/i18n/web`: the same strings plus the web editor's own (`*-web-*.ts`).

## Layout

Each dictionary is split by area into small files that are spread together: `en-home.ts`, `en-editing.ts`, `en-text.ts`, `en-visual.ts`, `en-brand.ts`, `en-compress.ts`, `en-export.ts`, `en-recorder.ts`, `en-templates.ts`, `en-feedback.ts`, and their `es-` twins. `en` is the source of truth: `es` is typed against it, so a missing or extra key fails the typecheck.

To add a string, add it to the `en-` file for its area and to the matching `es-` file. Never write user-facing text in an app.

## Checks

```sh
cd packages/i18n
bun run typecheck
```
