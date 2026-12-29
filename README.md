# web-widget

Webitel chat widget for customer sites. Two npm packages in one repo:

| Package | What it is |
| --- | --- |
| `@webitel/web-widget-core` | Chat client without UI: auth, connection, messages, history, variables. No runtime dependencies |
| `@webitel/web-widget-ui` | `<webitel-web-widget>` chat window. Uses core only through its public API. Built by a separate developer; for now a stub for testing core |

A customer who builds their own UI takes only core.

## Usage

```ts
import { createClient } from '@webitel/web-widget-core';
import { defineWebitelWebWidget } from '@webitel/web-widget-ui';

const client = createClient({
	baseUrl: 'https://example.webitel.com/api',
	channelId: 'your-widget-channel',
	auth: { getToken: () => fetchTokenFromYourBackend() },
});

await client.variables.set({ language: 'uk', cart: '3' });
await client.connect();

client.subscribe(() => render(client.getSnapshot()));
await client.messages.send({ body: 'Hello' });

// or the ready-made window
defineWebitelWebWidget();
document.querySelector('webitel-web-widget').client = client;

// when the client logs out on the site
client.reset();
```

More examples (site script, npm with Vite or Nuxt, an own core client): [packages/ui/docs/examples](packages/ui/docs/examples/README.md).

### Widget on a site

One call creates a guest client, adds `<webitel-web-widget>` to the page and connects. Visitors chat as guests: core creates and keeps a guest ID and gets its token with the Application's `issuer`. `recaptchaSiteKey` is needed only if the Application requires a captcha. Sites that need more of core (signed-in visitors, variables, custom storage) create the client with `createClient` and set it on the element.

```html
<script type="module">
	import { init, WebitelWebWidgetEvent } from 'https://cdn.example.com/webitel-web-widget/webitel-web-widget.js';

	const widget = init({
		// what goes to core's client
		client: {
			baseUrl: 'https://example.webitel.com',
			channelId: 'your-widget-channel',
			issuer: 'https://example.com',
			recaptchaSiteKey: 'your-site-key', // optional
		},
		// optional: what goes to the widget
		ui: {
			language: 'uk',
			loadWebitelFonts: false, // the browser's default sans-serif instead of Webitel's fonts
		},
	});

	widget.ready.catch((error) => console.error(error.code));
	document.querySelector('#chat-button').onclick = () => widget.toggle();
	widget.element.addEventListener(WebitelWebWidgetEvent.Unread, (event) => {
		badge.textContent = event.detail.count;
	});
</script>
```

| `<webitel-web-widget>` | |
| --- | --- |
| `client` | the core client (set by `init`, or by the site) |
| `language` | interface language (`en`, `uk`, `ru`, `es`, `kz`, `pl`, `ro`, `uz`, `vi`); also an HTML attribute. Without it: `<html lang>`, then the browser's language, then English |
| `loadWebitelFonts` | site script only. `false`: it doesn't load Webitel's fonts, text uses the browser's default sans-serif (default `true`); also an HTML attribute: `load-webitel-fonts="false"`. Read once, when the element starts: set the property before adding it to the page |
| `open()` / `close()` / `toggle()` | show or hide the chat window. Return promises: `open()` resolves once the window has rendered (the first time, its code downloads first), `close()` once it is hidden |
| event `open` / `close` | the window was shown or hidden |
| event `unread` | `detail.count`: unread messages changed |
| event `message` | `detail.message`: a new message |

Events are standard DOM events that bubble out of the shadow root, so they can be listened to on the element, a parent or `document`. Their names are also exported as `WebitelWebWidgetEvent` (`WebitelWebWidgetEvent.Unread` is `'unread'`); plain strings work the same.

### Fonts

The widget uses Montserrat and Work Sans. The font files are not in the JS bundle: the browser downloads them only when widget text needs them, and only the character sets on screen. If they can't be loaded, the widget falls back to the system sans-serif font.

- **Site script** (`dist/script/`): the fonts are in `dist/script/fonts/`, next to the script, and the script loads them from there itself. To use the browser's default sans-serif font instead, pass `ui: { loadWebitelFonts: false }` to `init()`, or write `<webitel-web-widget load-webitel-fonts="false">` if you add the element yourself. Host the whole `dist/script/` folder as is. The host has to send `Access-Control-Allow-Origin` for `.js` and `.woff2`, because the widget runs on other sites' domains; sites with a Content-Security-Policy allow that host in `script-src` and `font-src`.
- **npm package**: `loadWebitelFonts` doesn't apply here, the widget never loads fonts itself. Import them once, next to the widget, or don't, for the browser's default sans-serif. Your bundler copies the files into your build, so they are served from your own domain:

```ts
import '@webitel/web-widget-ui/fonts.css';
```

## Development

```bash
npm install
npm run build
npm test
npm run typecheck
npm run lint
npm run dev:example
```

Both packages share one version. Build order follows `workspaces` in `package.json`: core first, then ui.

`npm run dev:example` opens a test page backed by [MSW](https://mswjs.io) mocks of the IM API and the `/ws/im` socket (`mocks/`). The same handlers work in Node through `msw/node`. From the console, `mockServer.operatorSays('text')` sends an operator message and `mockServer.dropConnection()` drops the socket to check reconnect and catch-up. MSW needs Service Worker support, so open the page in a regular browser.

`npm run dev:example:dist` builds the ui package and opens the same page on the built site script (`packages/ui/dist/script`), the way QA and customers get the widget: use it to check that the build behaves like the sources.

A pre-commit hook (husky + lint-staged) runs `biome check --write` on staged files.

Technical decisions behind the ui package, with their context and alternatives: [`packages/ui/docs/adr`](packages/ui/docs/adr/README.md). What is knowingly not right yet: [`packages/ui/KNOWN_ISSUES.md`](packages/ui/KNOWN_ISSUES.md).

## CI

Every pull request runs lint, typecheck, tests and build with publint (`.github/workflows`).

Publishing is manual: run **Webitel web-widget pkg publish** and pick the bump (`patch`, `minor`, `major`) and the npm tag (`latest`, `next`). The workflow bumps both packages, builds them, publishes through npm trusted publishing (OIDC) and commits the new version back.