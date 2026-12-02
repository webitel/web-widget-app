# 1. The widget renders ui-sdk (PrimeVue) components inside a Shadow DOM, with PrimeVue's style, portal and tooltip modules swapped at build time

Date: 2026-11-26

## Status

Accepted. Verified in a spike on WEB-22 (ui-sdk buttons, popovers and tooltips
rendered and behaved correctly inside the shadow root).

## Context

The widget runs on customers' sites. Its styles must not leak onto the site,
and the site's styles must not break the widget. The team also wants to reuse
`@webitel/ui-sdk` components (buttons, avatars, inputs…) and, later,
`@webitel/ui-chats`, instead of building a second set of components.

ui-sdk is built on PrimeVue 4, which assumes it owns the page:

- `useStyle` writes every component's and the theme's `<style>` tags into
  `document.head`, which never reaches a shadow root;
- `Portal` teleports overlays (popover, select panels) to `document.body`,
  outside the widget;
- the `v-tooltip` directive hard-codes `document.body`;
- outside-click detection reads `event.target`, which the browser retargets to
  the host element for events coming out of a shadow root, so popovers closed
  as soon as they opened.

## Decision

Keep Shadow DOM and adapt PrimeVue, all in `src/shadow/`:

- Vite aliases (`build/shadow-aliases.ts`) replace `@primevue/core/usestyle`,
  `primevue/portal` and `primevue/tooltip` with versions that target the
  widget's shadow roots. The aliases also apply inside pre-bundled
  dependencies, so ui-sdk's own imports get the patched modules.
- Styles go into a shared registry and are adopted into every registered
  shadow root through `adoptedStyleSheets`. The registry lives on
  `globalThis`, because Vite pre-bundles a second copy of the module.
- Overlays render into an overlay layer at the top level of the shadow root,
  outside the widget window, so its overflow never clips them.
- A capture listener exposes the real event target across the shadow boundary.
- ui-sdk's global CSS is adopted into the shadow root with `:root` rewritten to
  `:host` (see [0007](0007-fonts-as-separate-files-next-to-the-script.md) for
  its fonts).

`setupShadowRoot(root)` wires all of it and is called once per widget, before
anything renders.

## Alternatives

- **iframe**: full isolation without patches, but ui-sdk would still need the
  same weight inside the frame, and sizing, positioning over the page,
  focus and communication with the host page all get harder.
- **Own lightweight components, no ui-sdk**: smallest bundle, but a second
  component set to design, build and keep in sync with the Workspace design.

## Consequences

- The widget depends on PrimeVue internals (`useStyle`, `Portal`, tooltip's
  `BaseDirective.extend`). A PrimeVue upgrade can break the patches; check
  popovers, tooltips and theme styles after every upgrade.
- Every Vite config that compiles the ui sources needs `shadowAliases`.
- The host element must stay unpositioned, because PrimeVue positions overlays
  in page coordinates.
