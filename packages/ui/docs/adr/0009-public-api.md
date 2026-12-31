# 9. Public API: a guest-only `init()`; `<webitel-web-widget>` exposes open/close/toggle and DOM events

Date: 2026-12-01

## Status

Accepted.

## Context

The Confluence page "Web SDK UI" (§6) sketches the component's API with working
names, leaving the final ones to the FE team: properties `token`, `bot`,
`theme`, `lang`, `context`; methods `open()` / `close()` / `toggle()`,
`setToken()`; DOM events `message`, `unread`, `closed`, `auth-error`. §3 adds a
one-call "drop-in" (`WebitelWebWidget.mount('#support', { token, bot })`).

The widget sits on `@webitel/web-widget-core`, whose real API differs:

- `createClient({ baseUrl, channelId, auth, captcha?, storage? })`, where
  `auth` is either `{ getToken(): Promise<string> }` (the site's backend issues
  tokens, core asks again when one expires) or `{ issuer, user? }`;
- no notion of a bot: a chat goes to `channelId`, and the channel's setup
  decides who answers;
- `client.variables.set()` for data the flow scheme reads;
- events `connection`, `message`, `typing`, `error` (`WidgetError` with a
  `code`), `reset`; no event for a finished chat.

## Decision

- **`init({ client, ui })`** (exported by both builds) covers only this
  version's scope, where visitors are guests. The options come in two groups, so
  it is clear what goes where and each can grow on its own: `client` for core
  (`baseUrl`, `channelId`, `issuer` and an optional `recaptchaSiteKey`) and the
  optional `ui` for the element (`language`, `loadWebitelFonts`). It creates the
  core client with `auth: { issuer }` (core makes and keeps a guest ID and gets
  its token with that issuer) and, given a site key, core's reCAPTCHA provider;
  adds `<webitel-web-widget>` to `document.body` and connects. It returns
  `{ client, element, ready, open, close, toggle, destroy }`; `ready` rejects
  with core's error if connecting fails.
- Left out of `init` on purpose: signed-in visitors (`auth.getToken`),
  `variables`, custom `storage` and placement. Sites that need them create the
  client with `createClient` and set it on the element; `init` gains options
  when the scope does.
- **`<webitel-web-widget>`** takes `client`, `language` and `loadWebitelFonts` (default
  `true`; `false` turns the site script's fonts off, see
  [0007](0007-fonts-as-separate-files-next-to-the-script.md)) as properties,
  `language` and `loadWebitelFonts` also as attributes (`load-webitel-fonts="false"`: an
  attribute arrives as text, so the string `"false"` is read as off). It
  exposes `open()` / `close()` / `toggle()` (Vue puts the
  root component's exposed members on the element), which return promises:
  the window's code downloads on the first open and closing ends with an
  animation, so `open()` resolves once the window has rendered and `close()`
  once it is hidden. It dispatches DOM events
  with `bubbles` and `composed`, so they reach listeners outside the shadow
  root: `open`, `close`, `unread` (`detail.count`), `message`
  (`detail.message`). The names are exported as `WebitelWebWidgetEvent`
  (`WebitelWebWidgetEvent.Open`, …): an object `as const` with PascalCase keys,
  the TypeScript style the team uses for new enums. Types:
  `WebitelWebWidgetElement`, `WebitelWebWidgetEventMap`.
- Mapping of the Confluence names:

| Confluence | Here | Why |
|---|---|---|
| `token` + `setToken()` | `issuer` (guests only) | no signed-in visitors in this version; later, core's `auth.getToken`, which core calls again when a token expires, so there is nothing to set |
| `bot` | `channelId` | core addresses channels; the page lists "Default bot in Application?" as open |
| `context` | — | not in this version; core's `variables.set()` when needed |
| `lang` | `language` | `init`'s `ui.language` and `<webitel-web-widget>` prop/attribute; see [0010](0010-languages.md) |
| `theme` | — | customization (WEB-36) |
| event `closed` | — | core has no "chat finished" signal yet |
| event `auth-error` | — | it asks the site for a new token; guests have none to give. An auth failure for a guest is a setup or backend problem, shown inside the widget (errors task, WEB-39); `widget.client.on('error')` still reports it. Comes back with signed-in visitors |

## Consequences

- Adding signed-in visitors or flow variables later is a new option in
  `init`'s `client`, mapped onto core; sites using `createClient` directly can do it today.
- `theme` and `closed` are added when their steps land, `auth-error` with signed-in visitors.
- The element is the event target for both entry points: `widget.element`
  after `init`, or the site's own `<webitel-web-widget>`.
