# Trimo Landing

The website at <https://trimo.evuo.cc>: a static Astro site in Spanish, with the home page and the privacy policy (`/privacidad`). It links to the web editor and the GitHub repo.

## Development

```sh
cd apps/landing
bun run dev        # Astro dev server
bun run build      # static build into dist/
bun run preview    # serve dist/
bun run typecheck  # astro check
```

## Layout

- `src/pages`: `index.astro`, `mcp.astro`, `privacidad.astro` and `f.astro` (shared filter links). `social-preview/[...lang].astro` renders the English README banner and the Spanish link preview. After changing it, build and run `bun run preview`. Capture both pages at 1280×720 with a device scale factor of 1.5 (1920×1080 output). Save `/social-preview/` into `.github/social-preview.jpg` for the root README and `/social-preview/es/` into `apps/landing/src/assets/trimo-social.jpg` for shared links. Wait for the fonts to load before taking each screenshot.
- `src/components`: the home sections: `Hero` (the cover video with a playable cut, split and undo demo, which can also load a local video without uploading it), `Tools` (filter, speed and text on a sample shot) and `Download`, plus the shared header and footer.
- `src/layouts/Layout.astro`: the shared head and metadata.
- `src/site.ts`: contact email, GitHub and web editor URLs.
- `public`: favicon, icon and `robots.txt`; `public/media` holds the demo video, its poster and filmstrip.

Type is Anton for headlines and Geist for the rest; the accent is lime `#cdff3d`. Both banners use a generated surf image. The surf footage is adapted from Mixkit (free license): clips 1163, 1042 and 1127.

Copy describes Trimo as a phone app for Android and iOS, plus the web editor.

## Deploy

The site deploys to Cloudflare Pages automatically after merges to `main` that touch `apps/landing` ([`deploy-landing.yml`](../../.github/workflows/deploy-landing.yml)). `bun run deploy` (Wrangler) deploys it by hand.
