# 4. ui-sdk is installed through the lean entry `@webitel/ui-sdk/lean` with only the components the widget renders

Date: 2026-11-26

## Status

Accepted. Needs a ui-sdk release containing `/lean`
([webitel-ui-sdk#2121](https://github.com/webitel/webitel-ui-sdk/pull/2121))
before the widget's CI can install it.

## Context

ui-sdk's default plugin (`app.use(WebitelUi)`) registers ~95 components and all
directives, and pulls in fonts, global CSS, `vidstack` (players), every
PrimeVue locale and all 266 icons. Measured in a throwaway build, it put
661 KB gzip of JS on every page before the widget rendered anything. The widget
uses about ten components.

ui-sdk exports its components as source (`@webitel/ui-sdk/components/...`),
but its PrimeVue setup (Webitel theme, dark-mode class, cascade layers) was
only reachable through the full plugin.

## Decision

- ui-sdk gets a lean entry, `@webitel/ui-sdk/lean`
  (`src/install.lean.ts` in webitel-ui-sdk): it sets PrimeVue up with the
  Webitel theme and registers only the components, PrimeVue components and
  directives passed in, plus one PrimeVue locale. The theme settings moved to
  `primevue.options.ts`, shared with the full plugin, which behaves as before.
- The widget installs it in `src/app/plugins/ui-sdk-lean` for the PrimeVue theme,
  locale and tooltip directive only. Its components import the ui-sdk
  components they render straight from ui-sdk sources, so nothing is
  registered globally and components used only in the lazily loaded chat
  window stay out of the page-load bundle.

## Consequences

- ui-sdk components used to render their children by global name without
  importing them (`WtButton` rendered `wt-loader` and `p-button`), so the widget
  had to register those too. After review, the components the widget uses
  import their children themselves, and the widget registers only what it
  renders directly. Older ui-sdk components still rely on global names; when
  the widget starts using one, add the imports in ui-sdk (or register the
  children here). Vue warns in dev about missing ones.
- `wt-icon` still loads every icon. The widget's build swaps that list for its
  own ([0011](0011-only-the-widgets-icons.md)).
- While developing ui-sdk and the widget together, ui-sdk is `npm link`ed
  ([0005](0005-dedupe-vue-and-primevue-for-linked-ui-sdk.md)).
