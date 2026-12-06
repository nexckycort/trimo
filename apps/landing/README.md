# Trimo Landing

The website at <https://trimo.nyv.app>: a static Astro site in Spanish, with the home page and the privacy policy (`/privacidad`). It links to the web editor and the GitHub repo.

## Development

```sh
cd apps/landing
bun run dev        # Astro dev server
bun run build      # static build into dist/
bun run preview    # serve dist/
bun run typecheck  # astro check
```

## Layout

- `src/pages`: `index.astro` and `privacidad.astro`.
- `src/components`: the page sections (hero, demo, toolkit, performance, community…) and the phone mockups of the app's screens.
- `src/layouts/Layout.astro`: the shared head and metadata.
- `src/site.ts`: contact email, GitHub and web editor URLs.
- `public`: favicon, icon and `robots.txt`.

Copy describes Trimo as a phone app for Android and iOS, plus the web editor.

## Deploy

The site deploys to Cloudflare Pages automatically after merges to `main` ([`deploy-landing.yml`](../../.github/workflows/deploy-landing.yml)). `bun run deploy` (Wrangler) deploys it by hand.
