# 10. Languages: one vue-i18n instance in ui-sdk's mode; the language comes from config, page or browser; PrimeVue texts load per language

Date: 2026-12-01

## Status

Accepted.

## Context

The widget has to speak every language Webitel's UI supports: `en`, `uk`, `ru`,
`es`, `kz`, `pl`, `ro`, `uz`, `vi` (the set `@webitel/ui-sdk` and
`@webitel/ui-chats` ship). Webitel writes Kazakh as `kz`; browsers and
PrimeVue's locale package use the ISO code `kk`.

Three kinds of text are involved:

- the widget's own (launcher and window labels, "Powered by");
- texts of ui-sdk and ui-chats components, which use vue-i18n (`$t`,
  `useI18n`) and expect the app's instance;
- PrimeVue's built-in texts (day and month names, "Clear", …), set through its
  `locale` config.

The site may or may not know the visitor's language.

## Decision

- **Which language:** the site's `language` (`init` option, `<webitel-widget>`
  prop or attribute), then the page's `<html lang>`, then the browser's
  languages, then English. Region and case are ignored (`uk-UA` → `uk`), `kk`
  reads as `kz`. Changing the prop or attribute switches the widget live.
- **One vue-i18n instance** created in `configureApp`
  (`src/app/configure-app.ts`), in ui-sdk's own mode (`legacy: false`, English
  fallback), so ui-sdk and ui-chats components can share it later. The widget's
  texts sit under `widget.*` to stay clear of theirs. Each language has its file
  in `src/app/locale/<language>/`; only English has texts for now, the others
  are empty objects until BA delivers the translations, and fall back to English
  (PrimeVue's texts are already per language).
- **Inside a custom element** vue-i18n finds the instance through
  `I18nInjectionKey`, not through what `app.use()` registers, so the instance is
  also `provide`d under that key; without it `useI18n()` throws
  `NOT_INSTALLED_WITH_PROVIDE`.
- **"Powered by {brand}"** is one message with a slot (`<i18n-t>`), so each
  language orders the words its own way and the brand keeps its markup.
- **PrimeVue's texts** follow the same language. Each language's file from
  `primelocale` is a separate chunk loaded when that language is used; English
  is bundled as the default.
- Build flags: `__VUE_I18N_FULL_INSTALL__` (global `$t`, `<i18n-t>`),
  `__VUE_I18N_LEGACY_API__` off, no production devtools.

## Consequences

- vue-i18n with its message compiler adds ~22 KB gzip to page load (253 →
  275 KB, budget 350). Precompiling messages with `@intlify/unplugin-vue-i18n`
  and the runtime-only build could take ~10 KB back if the budget gets tight.
- The size check counts every language's PrimeVue file as "on open" (~16 KB in
  total); a visitor downloads one, about 2 KB.
- BA's translations fill the empty `src/app/locale/<language>/<language>.ts` files;
  they are typed against `en.ts`, so a misspelled key fails the type check.
  Once a language is complete, its type can switch from
  `Partial<WidgetMessages>` to `WidgetMessages` to make missing keys fail too.
