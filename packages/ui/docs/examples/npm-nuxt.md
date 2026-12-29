# npm package with Nuxt

The widget is a custom element and uses `window` and `document`, so in Nuxt it
runs only in the browser: a client-only plugin. The fonts are plain CSS, which
Nuxt handles on both the server and the browser.

```sh
npm install @webitel/web-widget-ui @webitel/web-widget-core
```

```ts
// nuxt.config.ts
export default defineNuxtConfig({
	css: ['@webitel/web-widget-ui/fonts.css'], // optional: without it, the browser's default sans-serif font
});
```

```ts
// plugins/webitel-web-widget.client.ts: `.client` keeps it out of server rendering
import { init } from '@webitel/web-widget-ui';

export default defineNuxtPlugin(() => {
	const widget = init({
		client: {
			baseUrl: 'https://example.webitel.com',
			channelId: 'your-widget-channel',
			issuer: 'https://example.com',
		},
	});

	widget.ready.catch((error) => console.error('Chat is unavailable:', error.code));

	return {
		provide: {
			chat: widget, // `useNuxtApp().$chat.open()` anywhere in the app
		},
	};
});
```
