# Architecture decisions: `@webitel/web-widget-ui`

Technical decisions behind the widget package, with the context and the
alternatives that were weighed. Add a new file for a new decision; when a
decision changes, mark the old one as superseded instead of rewriting it.

| # | Decision |
|---|---|
| [0001](0001-shadow-dom-with-ui-sdk-components.md) | ui-sdk (PrimeVue) components inside a Shadow DOM, with PrimeVue's style, portal and tooltip modules swapped at build time |
| [0002](0002-two-builds-npm-and-site-script.md) | Two builds: npm package with core external, and a self-contained site script as an ES module |
| [0003](0003-vue-custom-element-with-custom-element-sfcs.md) | `<webitel-chat>` is Vue's `defineCustomElement`; every SFC compiles in custom-element mode |
| [0004](0004-lean-ui-sdk-install.md) | ui-sdk installed through `@webitel/ui-sdk/lean` with only the components the widget renders |
| [0005](0005-dedupe-vue-and-primevue-for-linked-ui-sdk.md) | Vue and PrimeVue always resolve from the widget's copy, also with a linked ui-sdk |
| [0006](0006-bundle-size-budgets.md) | Size budgets: 350 KB gzip on page load, 150 KB on first open, enforced by the build |
| [0007](0007-fonts-as-separate-files-next-to-the-script.md) | Fonts as separate woff2 files next to the script, or the `fonts.css` entry for npm |
| [0008](0008-core-client-state-as-vue-refs.md) | Core's client state mirrored as shallow refs through one provided composable |
| [0009](0009-public-api.md) | `init()` takes core's client options; `<webitel-chat>` exposes open/close/toggle and DOM events |
| [0010](0010-languages.md) | One vue-i18n instance in ui-sdk's mode, language from config, page or browser; PrimeVue texts per language on demand |
| [0011](0011-only-the-widgets-icons.md) | Only the widget's icons are bundled: ui-sdk's icon list is swapped for the widget's at build time |
