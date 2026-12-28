# Site script

For any site, without a build step. The script contains the widget and core;
the fonts load from the `fonts/` folder next to it, so nothing else is needed.

```html
<!doctype html>
<html lang="uk">
	<body>
		<!-- the site's own content -->

		<script type="module">
			import { init, WebitelWebWidgetEvent } from 'https://widget.example.com/webitel-web-widget/webitel-web-widget.js';

			const widget = init({
				client: {
					baseUrl: 'https://example.webitel.com',
					channelId: 'your-widget-channel',
					issuer: 'https://example.com',
					recaptchaSiteKey: 'your-site-key', // only if the Application requires a captcha
				},
				// ui: { loadWebitelFonts: false }, // no Webitel fonts: the browser's default sans-serif
			});

			widget.ready.catch((error) => console.error('Chat is unavailable:', error.code));

			widget.element.addEventListener(WebitelWebWidgetEvent.UNREAD, (event) => {
				document.title = event.detail.count ? `(${event.detail.count}) My site` : 'My site';
			});
		</script>
	</body>
</html>
```

The launcher appears in the bottom-right corner. Without `language` the widget
takes `<html lang>` (here `uk`), then the browser's languages, then English.

## What gets loaded

| When | What |
|---|---|
| page load | `webitel-web-widget.js`; for a language other than English, also PrimeVue's texts for it (about 2 KB) |
| first open of the chat window | the window's chunk, from the same folder |
| when widget text first appears | the font files it needs, from `fonts/` next to the script (none with `loadWebitelFonts: false`) |

## Hosting

Publish the whole `dist/script/` folder as is. The host sends
`Access-Control-Allow-Origin` for `.js` and `.woff2`, because the script runs on
other sites' domains. A site with a Content-Security-Policy adds that host to
`script-src` and `font-src`.
