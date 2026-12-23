# 11. Only the widget's icons are bundled: ui-sdk's icon list is swapped at build time

Date: 2026-12-02

## Status

Accepted.

## Context

- `wt-icon` reads SVGs from ui-sdk's icon repository
  (`src/assets/icons/iconsRepository.ts`). The repository fills itself with
  all 266 icons from its `./sprite` list as soon as it is imported, so any
  bundle that renders `wt-icon` carries every icon.
- The widget renders two icons, `chat--filled` and `close`. The other 264 cost
  ~114 KB gzip on page load: 275 KB of the 350 KB budget
  ([0006](0006-bundle-size-budgets.md)).
- Most Webitel apps load ui-sdk twice: the plugin from the built `dist`, and
  many components from source (`@webitel/ui-sdk/components/...`; e.g. 90 such
  imports in agent-workspace-app, 43 in crm). Each copy has its own icon
  repository, and the source copy relies on filling itself on import.
  cc-history reads icons from it through `@webitel/ui-sdk/icons`.

## Decision

- `build/vite-plugins/widget-icons.ts`, a Vite plugin in the widget's build, resolves the
  repository's `./sprite` import to the widget's own list,
  `src/app/assets/icons/sprite/index.ts`, instead of ui-sdk's.
- `src/app/assets/icons/sprite/index.ts` imports each SVG from ui-sdk's sprite folder
  (`ui-sdk-icons/<name>.svg?raw`; the plugin maps the prefix to that folder) and
  exports them under the names `wt-icon` is given.
- The plugin fails the build if it never sees the repository's import, so a
  move or rename in ui-sdk can't quietly bring all 266 icons back.

## Alternatives

- **Stop the repository filling itself in ui-sdk**, filling it only from the
  full install, and let the lean install register its own icons: the clean fix,
  but components imported from source would lose their icons in every app that
  also uses the built plugin, including `WtButton`, which imports `WtIcon`
  from source. Safe only after every app is checked and adjusted.
- **Register the widget's icons from a vendored copy of the SVGs**: still
  bundles ui-sdk's full list, since `wt-icon` imports the repository anyway.
- **Keep all icons**: within budget today, but a third of it for icons that
  are never shown.

## Consequences

- Page load went from 275 KB to 160.7 KB gzip; both builds contain only the
  widget's icons.
- An icon the widget starts using must be added to `src/app/assets/icons/sprite/index.ts`. A
  missing one renders as its name in plain text; nothing catches it
  automatically.
- The plugin depends on ui-sdk's internal file layout
  (`ui-sdk/src/assets/icons/iconsRepository.ts` importing `./sprite`). When
  ui-sdk changes it, the build fails and `ICONS_REPOSITORY_PATTERN` needs
  updating.
- The swap applies wherever the widget's Vite config runs: both builds, the
  dev server and tests.
