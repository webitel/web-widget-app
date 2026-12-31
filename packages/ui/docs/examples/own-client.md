# Own core client

`init()` covers guests and the options this version needs. A site that needs
more of core (for example its own storage, or setting chat variables) creates
the client with `createClient` and gives it to the element.

```ts
import { createClient } from '@webitel/web-widget-core';
import { defineWebitelWebWidget, WebitelWebWidgetEvent, type WebitelWebWidgetElement } from '@webitel/web-widget-ui';
import '@webitel/web-widget-ui/fonts.css';

const client = createClient({
	baseUrl: 'https://example.webitel.com',
	channelId: 'your-widget-channel',
	auth: {
		issuer: 'https://example.com',
	},
});

defineWebitelWebWidget(); // registers <webitel-web-widget>; pass a name to use another tag

const chat = document.createElement('webitel-web-widget') as WebitelWebWidgetElement;
chat.client = client;
chat.language = 'uk';
document.body.append(chat);

chat.addEventListener(WebitelWebWidgetEvent.Open, () => console.log('chat opened'));

// the element doesn't connect on its own: the site decides when
await client.connect();
```

The same element can sit in HTML, with the client set from the script:

```html
<webitel-web-widget language="uk"></webitel-web-widget>
```

```ts
document.querySelector<WebitelWebWidgetElement>('webitel-web-widget')!.client = client;
```
