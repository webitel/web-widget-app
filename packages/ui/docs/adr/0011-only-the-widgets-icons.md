# 11. Only the widget's icons are bundled: the lean install registers them

Date: 2026-12-02 (revised 2026-12-23)

## Status

Accepted. Revised after review: the first version swapped ui-sdk's icon list
at build time with a Vite plugin in the widget.

## Context

- `wt-icon` reads SVGs from ui-sdk's icon repository
  (`src/assets/icons/iconsRepository.ts`). Until ui-sdk changed it, the
  repository filled itself with all 266 icons from its `./sprite` list as soon
  as it was imported, so any bundle that rendered `wt-icon` carried every icon.
- The widget renders two icons, `chat--filled` and `close`. The other 264 cost
  ~114 KB gzip on page load: 275 KB of the 350 KB budget
  ([0006](0006-bundle-size-budgets.md)).
- Most Webitel apps load ui-sdk twice: the plugin from the built `dist`, and
  many components from source (`@webitel/ui-sdk/components/...`). Each copy
  had its own repository, and the source copy relied on filling itself.

## Decision

- ui-sdk's repository no longer fills itself. The default install registers
  every icon; the lean install (`@webitel/ui-sdk/lean`,
  [0004](0004-lean-ui-sdk-install.md)) only the ones passed in its `icons`
  option. Both copies of the repository share one store on `globalThis`, so
  apps that render `wt-icon` from source keep getting every icon from the
  default install. ui-sdk sanitizes an icon when `wt-icon` reads it, since the
  shared store is reachable from the page.
- `src/app/assets/icons/sprite/index.ts` imports each SVG the widget renders
  from ui-sdk (`@webitel/ui-sdk/icons/sprite/<name>.svg?raw`) under the name
  `wt-icon` is given, and `plugins/ui-sdk-lean` passes the list as `icons`.

## Alternatives

- **A Vite plugin in the widget that swaps the repository's `./sprite` import
  for the widget's list** (this ADR's first version): worked, but depended on
  ui-sdk's internal file layout and fixed a ui-sdk problem from outside.
- **A build flag in ui-sdk** (`define` plus a pure annotation on the sprite)
  that drops the full list: no runtime change for other apps, but still a
  build-time switch every lean app has to know about.
- **Keep all icons**: within budget, but a third of it for icons that are never
  shown.

## Consequences

- Page load went from 275 KB to ~162 KB gzip; both builds contain only the
  widget's icons.
- An icon the widget starts using must be added to
  `src/app/assets/icons/sprite/index.ts`. A missing one renders as its name in
  plain text; nothing catches it automatically.
- Needs a ui-sdk release with the shared repository and the lean `icons`
  option.
