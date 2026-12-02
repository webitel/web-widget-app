# 7. Fonts are separate woff2 files: next to the site script, or the `fonts.css` entry for npm; ui-sdk's embedded fonts are stripped

Date: 2026-11-27

## Status

Accepted. Approach discussed with the team lead.

## Context

- ui-sdk's global CSS embeds every Montserrat face (weights 100–900, normal and
  italic) as base64, and the whole set appears twice, plus a password-masking
  font: 38 `@font-face` rules, ~3.7 MB gzip of the widget's 3.96 MB bundle.
- The widget design uses Montserrat for the widget's own UI and Work Sans
  Light 300 / Light 300 italic for message text, times and system events,
  following Workspace (agent-workspace-app ADR-0024). Work Sans has no
  Cyrillic; Cyrillic falls back to Montserrat.
- The widget may run with or without internet access: Webitel cloud,
  on-prem installs in closed networks, sites with strict Content-Security-Policy.
  A third-party CDN cannot be assumed reachable.
- None of the measured competitor widgets embed fonts. They either use the
  system font (Intercom, LiveChat, JivoChat, Chatwoot) or load woff2 files
  split by character set from their own host (Crisp, Olark, Tidio, HubSpot).
  The current omnichannel widget embeds two full TTF faces as base64: 637 KB of
  its 956 KB CSS.

## Decision

- `build/vite-plugins/strip-ui-sdk-fonts.ts` removes all `@font-face` rules from ui-sdk's
  CSS at build time, before Vite turns it into a string.
- The widget ships its own fonts (`src/app/assets/fonts/font-faces.ts`), copied from the
  `@fontsource` packages (SIL Open Font License, licenses shipped with them):
  - Montserrat variable (all weights in one file per character set): latin,
    latin-ext, cyrillic, cyrillic-ext, vietnamese;
  - Work Sans 300 and 300 italic: latin, latin-ext, vietnamese (static files
    are smaller than the variable font for two styles).
- Each file is an `@font-face` with a `unicode-range`, so the browser downloads
  a file only when rendered text needs it.
- Own family names, `"Webitel Montserrat"` and `"Webitel Work Sans"`, so a
  site's own Montserrat or Work Sans never mixes with the widget's. ui-sdk's
  CSS is rewritten to the widget's name followed by `sans-serif`.
- Where the files come from (`build/vite-plugins/widget-fonts.ts`,
  `src/app/assets/fonts/install-fonts.ts`):
  - **site script**: `dist/script/fonts/`, next to the script. The script
    declares them itself on the page, from `new URL('fonts/', import.meta.url)`,
    so wherever the folder is hosted no other host is involved;
  - **npm package**: the entry `@webitel/web-widget-ui/fonts.css` with relative
    URLs. The site imports it once and its bundler serves the files from the
    site's own domain. The npm build declares nothing itself;
  - **dev server**: served from `node_modules` at `/@webitel-web-widget-fonts/`.
- `@font-face` rules go on the page, not in the shadow root, where browsers
  don't reliably load them.
- A site using the script can turn the fonts off with `init({ ui: { loadWebitelFonts: false } })`,
  or `load-webitel-fonts="false"` on its own `<webitel-web-widget>`
  ([0009](0009-public-api.md)): the element then declares nothing, no font file
  is requested, and text uses the browser's default sans-serif. This needs no
  second build: the font files are never part of the JS bundle, the script
  only declares them on the page at runtime, so the option simply skips that.
  With the npm package the option does nothing: the site's import of
  `fonts.css` (or its absence) decides, since only the site's bundler can put
  the files on the site's domain.

## Alternatives

- **Embed latin and cyrillic in the bundle** (~63 KB gzip on every page; all
  five character sets would be ~175 KB): self-contained, but every page view
  pays for it, and other languages' special letters fall back to the system font.
- **Keep only the needed faces from ui-sdk**: each face is a full static font
  (~100 KB), four weights ~405 KB, over the whole budget.
- **jsDelivr URL pinned to the package version**: no hosting needed, but fails
  in closed networks, under strict CSP and where third-party CDNs are blocked.
- **System font only**: zero cost, but doesn't match the design.

## Consequences

- The site script went from 3.96 MB to ~258 KB gzip on page load.
- A typical en/uk visitor downloads ~40–85 KB of fonts once, when widget text
  first needs them; later visits use the browser cache.
- If a font file can't be loaded, text renders in the system sans-serif and the
  widget keeps working.
- The first time text appears, it can show in the system font for a moment
  before swapping (`font-display: swap`).
- Some character-set ranges overlap (e.g. Ukrainian ґ is in both cyrillic and
  cyrillic-ext, Romanian ă in both latin-ext and vietnamese), so such text
  downloads both files.
- npm users who skip the `fonts.css` import, and script users who pass
  `loadWebitelFonts: false`, get the browser's default sans-serif font.
- The npm package carries the font files twice (once per build), ~250 KB each.
