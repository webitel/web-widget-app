# Known issues

Things in the ui package that are knowingly not right yet, in one place. Each
entry says where it shows up and what would fix it; remove the entry with the
fix.

Entries are numbered `KI-01`, `KI-02`, …, and a number is never reused, so it
always means the same issue. Code that works around an issue names it in a
comment (`KI-01`), so searching for the number finds every place to clean up
with the fix.

## KI-01. Values Figma's "Widget" variables don't define

The launcher's and the window's shadows and the widget's z-index have no Figma
variable, so the widget's `theme.css` defines them itself
(`--wt-widget-launcher-shadow`, `--wt-widget-window-shadow`,
`--wt-widget-z-index`). **Fix:** variables from the designer, then the
styleguide (`@webitel/styleguide/web-widget`) provides them and these go.

## KI-02. `injection "darkMode" not found` in the console

ui-sdk's `WtButton` injects `darkMode`, which only ui-sdk's default install
provides; the lean install the widget uses doesn't. Vue warns in development;
the button works. **Fix:** a default for the injection in ui-sdk, or the lean
install providing it.

## KI-03. Texts only in English

The widget's own texts exist only in English; the other eight languages are
empty and fall back to it ([ADR 0010](docs/adr/0010-languages.md)). **Fix:**
the translations from BA.
