# Using the widget: examples

Short snippets of what a site writes to add the widget, one file per way of
using it. The options and events are the same everywhere; what differs is
where the code comes from and who serves the fonts.

| Example | For |
|---|---|
| [Site script](site-script.md) | any site, no build step: one `<script type="module">` from the host where the widget is published |
| [npm package with Vite](npm-vite.md) | sites built with a bundler (Vite, webpack, Rollup) |
| [npm package with Nuxt](npm-nuxt.md) | Nuxt sites: the widget runs in the browser only |
| [Own core client](own-client.md) | sites that need more of core than `init()` sets up |

Why there are two builds: [ADR 0002](../adr/0002-two-builds-npm-and-site-script.md).
Fonts: [ADR 0007](../adr/0007-fonts-as-separate-files-next-to-the-script.md).
