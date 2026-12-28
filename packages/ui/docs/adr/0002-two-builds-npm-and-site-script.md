# 2. Two builds: an npm package with core external, and a self-contained site script as an ES module

Date: 2026-11-26

## Status

Accepted.

## Context

WEB-25 asks for two deliveries: an npm package and "one script for the site".

- Most customer sites (WordPress, Tilda, Shopify, plain HTML) have no bundler.
  They paste a snippet, as with the current omnichannel widget served from
  `cloud.webitel.ua`. A browser cannot resolve a bare import such as
  `@webitel/web-widget-core`, so the npm output cannot be used there.
- Sites with their own bundler, and customers who build their own UI on core,
  install from npm. For them core must stay a peer dependency, so they don't
  ship two copies of it.

## Decision

`vite.config.ts` builds the same sources twice:

- **npm** (`vite build`): `dist/index.js`, core external.
- **site script** (`vite build --mode script`): `dist/script/webitel-web-widget.js`
  from `src/script.ts`, which re-exports core and the widget, so nothing is
  external. The `unpkg` and `jsdelivr` fields in `package.json` point to it.

The site script stays an **ES module** (`<script type="module">`), not IIFE,
so dynamic imports still split into chunks: the chat window can load on first
open (see [0006](0006-bundle-size-budgets.md)). Every current browser supports
module scripts.

Vue, PrimeVue, vue-i18n and ui-sdk are bundled into both builds and stay
devDependencies: listing them as dependencies would make sites install them
for nothing. Library mode leaves `process.env.NODE_ENV` in place, so the config
defines it as `production`.

## Alternatives

- **IIFE single file**: works with a classic `<script>`, but cannot code-split,
  so the whole window would load with every page.
- **One build with core always bundled**: npm users who also use core directly
  would ship it twice, against the current design where ui uses core as a peer.

## Consequences

- `dist/script/` is a self-contained folder (script, chunks, fonts) that can be
  hosted anywhere by copying it as is. The host must send
  `Access-Control-Allow-Origin` for `.js` and `.woff2`, because module scripts
  and fonts are fetched cross-origin.
- The npm package carries both builds.
