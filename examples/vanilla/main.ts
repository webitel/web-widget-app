import { createClient } from '@webitel/web-widget-core';
import {
	defineWebitelWebWidget,
	type WebitelWebWidgetElement,
	WebitelWebWidgetEvent,
} from '@webitel/web-widget-ui';
import { startMockServer } from '../../mocks/browser';
import { MOCK_BASE_URL } from '../../mocks/handlers';
import { type DebugChatElement, defineDebugChat } from './debug-chat';

await startMockServer();

const client = createClient({
	baseUrl: MOCK_BASE_URL,
	channelId: 'fake-widget',
	auth: {
		issuer: 'https://fake.webitel.local',
	},
});

client.on('error', (error) => console.error(error.code, error));
client.on('unknown', (event) => console.warn('unknown event', event));
void client.variables.set({
	language: 'uk',
});

defineDebugChat();
const chat = document.querySelector<DebugChatElement>('#chat');
if (chat) chat.client = client;

// [Claude] The real widget, on the same client as the debug window: both show one conversation. Its DOM events are logged to the console.
defineWebitelWebWidget();
const widget = document.querySelector<WebitelWebWidgetElement>('#widget');
if (widget) {
	widget.client = client;
	for (const name of Object.values(WebitelWebWidgetEvent)) {
		widget.addEventListener(name, (event) =>
			console.info(`widget: ${name}`, (event as CustomEvent).detail),
		);
	}
}

client.connect().catch((error) => console.error(error));
