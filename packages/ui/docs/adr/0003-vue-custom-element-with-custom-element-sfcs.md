# 3. `<webitel-web-widget>` is Vue's `defineCustomElement`, and every SFC compiles in custom-element mode

Date: 2026-11-26

## Status

Accepted.

## Context

The widget is a Web Component, `<webitel-web-widget>`, whose UI is written in Vue.
Two ways to get there:

- a hand-written `HTMLElement` that opens a shadow root and mounts a Vue app
  with `createApp`;
- Vue's `defineCustomElement`.

With `createApp`, every component's `<style>` (ours and ui-sdk's, imported
from source) is extracted by the build into a separate CSS file. Nothing puts
that file inside the shadow root, so components render unstyled.

## Decision

- The element is named `<webitel-web-widget>`, not `<webitel-chat>`: the widget
  will hold more than the chat (calls, a callback request, links to other
  messengers). Components that belong to the chat keep "chat" in their own
  names. "Web widget" as in the packages (`@webitel/web-widget-*`) and core's
  `WebWidgetClient`, so it isn't mistaken for other Webitel widgets.
- The element is `defineCustomElement(TheApp, { configureApp })` (`src/public-api/element.ts`);
  `configureApp` (`src/app/configure-app.ts`) sets up the Vue app, like `main.ts` in the other apps.
  In Vue 3.5 it injects each component's styles into the shadow root when the
  component first renders, including components loaded later (async).
- `@vitejs/plugin-vue` runs with `features.customElement: true`, so every SFC,
  ui-sdk's included, compiles its `<style>` to a string Vue can inject.
- The root component calls `setupShadowRoot(useShadowRoot())` in its setup,
  before any child renders ([0001](0001-shadow-dom-with-ui-sdk-components.md)).
- The public API stays as before: `defineWebitelWebWidget()` and
  `element.client = client` (a prop).
- Public types do not mention Vue (`HTMLElement & { client }`): Vue is bundled,
  and sites using the npm package may not have it installed.

## Consequences

- `.vue` files need `vue-tsc` for type checking; `typecheck` and the
  declaration build use it, in the package and at the root (the root also
  type-checks the ui sources through the example).
- `isolatedDeclarations` is off for the ui package only: the code vue-tsc
  generates for `.vue` files cannot satisfy it. Core keeps it.
- Component styles live inside the JS bundle as strings, which counts toward
  the size budget.
