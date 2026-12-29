import {
	type ClientOptions,
	createClient,
	createRecaptchaProvider,
} from '@webitel/web-widget-core';
import {
	defineWebitelWebWidget,
	type WebitelWebWidgetElement,
	WebitelWebWidgetEvent,
} from '@webitel/web-widget-ui';
import { startMockServer } from '../../mocks/browser';
import { MOCK_BASE_URL } from '../../mocks/handlers';
import { type DebugChatElement, defineDebugChat } from './debug-chat';

const env = import.meta.env;

const mockOptions: ClientOptions = {
	baseUrl: MOCK_BASE_URL,
	channelId: 'fake-widget',
	auth: {
		issuer: 'https://fake.webitel.local',
	},
};

// Set VITE_BASE_URL in .env.local to talk to a real backend instead of the mocks.
async function getOptions(): Promise<ClientOptions> {
	if (!env.VITE_BASE_URL) {
		await startMockServer();
		return mockOptions;
	}
	const options: ClientOptions = {
		baseUrl: env.VITE_BASE_URL,
		socketUrl: env.VITE_SOCKET_URL,
		channelId: env.VITE_CHANNEL_ID ?? '',
		auth: {
			issuer: env.VITE_ISSUER ?? '',
		},
	};
	if (env.VITE_RECAPTCHA_SITE_KEY) {
		options.captcha = {
			provider: createRecaptchaProvider(env.VITE_RECAPTCHA_SITE_KEY),
		};
	}
	return options;
}

const client = createClient(await getOptions());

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
			console.info(`widget: ${name}`, event.detail),
		);
	}
}

client.connect().catch((error) => console.error(error));
