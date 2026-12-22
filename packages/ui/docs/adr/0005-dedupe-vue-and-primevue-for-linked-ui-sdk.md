# 5. Vue, vue-i18n and PrimeVue always resolve from the widget's own copy, also when ui-sdk is `npm link`ed

Date: 2026-11-26

## Status

Accepted.

## Context

Changes to ui-sdk and the widget are developed together, with ui-sdk
`npm link`ed into web-widget-app. A linked package resolves its imports from its
own repository's `node_modules`. The ui-sdk repo had Vue 3.5.39, the widget
Vue 3.5.46, so the build would contain:

- two Vue runtimes: components from different copies don't share
  `provide`/`inject` or reactivity, and the bundle grows by ~40 KB;
- two copies of `@primeuix/styled`, which holds PrimeVue's theme state, so
  ui-sdk components would not see the theme;
- a type error: `App` from one Vue copy is not assignable to `App` from the
  other (`app.use(WebitelUiLean)` failed with "No overload matches this call").

## Decision

- `resolve.dedupe` in `vite.config.ts`: `vue`, `vue-i18n`, `primevue`,
  `@primevue/core`, `@primeuix/styled`, `@primeuix/utils`.
- A `paths` entry mapping `vue` to the widget's copy in `tsconfig.json`,
  `tsconfig.build.json` (which overrides `paths`) and the root `tsconfig.json`.
  ui-sdk's own tsconfig does the same for the same reason.

## Consequences

- With a normal (unlinked) install these settings change nothing.
- The bundle contains a single Vue; checked through the source map.
- `npm install` in web-widget-app replaces the linked ui-sdk with the npm
  version; re-link it afterwards.
