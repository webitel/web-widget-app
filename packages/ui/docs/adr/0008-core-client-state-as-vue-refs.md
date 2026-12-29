# 8. Components read core's client through one provided composable that mirrors its store as shallow refs

Date: 2026-11-27

## Status

Accepted.

## Context

`@webitel/web-widget-core` is another developer's package and has no UI
dependencies. Its client works like a small external store:

- `getSnapshot()` returns an immutable `ChatState` that is replaced on every
  change, and `subscribe()` notifies about it;
- connection changes, typing, errors and reset come through `on(event)`;
- core reconnects by itself, and `reset()` clears its store and notifies
  subscribers.

The site sets the client on the element (`element.client = client`) and can
replace or clear it.

## Decision

- `src/app/composables/widget-client.ts`: `provideWidgetClient()` in the root
  component, `useWidgetClient()` in any descendant. It exposes `chat`
  (snapshot), `connectionState`, `unreadCount` (core's `countUnread`) and the
  `client` itself for actions.
- `shallowRef`, not `reactive`: snapshots are immutable and replaced whole, so
  deep proxies would only add cost.
- A `watch` on the `client` prop subscribes to the current client and
  unsubscribes from the previous one. Subscriptions end with the component
  scope, i.e. when the element leaves the page.
- No special handling for reset or reconnect: the UI mirrors what core reports.
- The element does not call `client.connect()`: the site does, or the
  `init()` of the site script will.

## Consequences

- One subscription per widget, shared by all components.
- Typing and errors are added to the same composable by their own tasks
  (WEB-34, WEB-39).
- The composable is tested against a fake client that implements only the store
  and the `connection` event.
