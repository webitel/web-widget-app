# npm package with Vite

For sites built with a bundler. The example uses Vite; webpack and Rollup work
the same way.

```sh
npm install @webitel/web-widget-ui @webitel/web-widget-core
```

```ts
// src/main.ts
import { init, WebitelWebWidgetEvent } from '@webitel/web-widget-ui';
import '@webitel/web-widget-ui/fonts.css'; // optional, see below

const widget = init({
	client: {
		baseUrl: 'https://example.webitel.com',
		channelId: 'your-widget-channel',
		issuer: 'https://example.com',
	},
	ui: {
		language: 'uk', // optional
	},
});

widget.ready.catch((error) => console.error('Chat is unavailable:', error.code));

// the site's own "Chat with us" button
document.querySelector('#chat-button')?.addEventListener('click', () => widget.toggle());

widget.element.addEventListener(WebitelWebWidgetEvent.UNREAD, (event) => {
	document.querySelector('#chat-badge')!.textContent = String(event.detail.count || '');
});
```

## Fonts

`@webitel/web-widget-ui/fonts.css` declares the widget's fonts with relative
URLs. Your bundler copies the font files into your build, so they are served
from your own domain, and the browser downloads one only when widget text needs
it.

Without this import the widget uses the browser's default sans-serif font
(Arial, Helvetica or Roboto, depending on the system). Nothing else changes.
With the npm package this import is the only switch: `loadWebitelFonts` is for
the site script, which has no bundler to copy the files.

## In a Vue app

`init()` adds `<webitel-web-widget>` to `document.body` itself, so the app's templates
don't need the tag. To place it in a template instead, define the element and
tell Vue's compiler it is a custom element:

```ts
// vite.config.ts
vue({
	template: {
		compilerOptions: {
			isCustomElement: (tag) => tag === 'webitel-web-widget',
		},
	},
});
```

The element then needs a core client: see [Own core client](own-client.md).
