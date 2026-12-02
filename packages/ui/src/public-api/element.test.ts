import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	createFakeClient,
	createMessage,
	EMPTY_CHAT,
} from '../test/fake-client';
import {
	defineWebitelChat,
	WEBITEL_CHAT_TAG,
	type WebitelChatElement,
} from './element';
import { WebitelChatEvent } from './events';

const mount = async (client?: WebitelChatElement['client']) => {
	const element = document.createElement(
		WEBITEL_CHAT_TAG,
	) as WebitelChatElement;
	if (client) {
		element.client = client;
	}
	document.body.append(element);
	await vi.waitFor(() => {
		expect(
			element.shadowRoot?.querySelector('.widget-launcher'),
		).not.toBeNull();
	});
	return element;
};

const find = (element: WebitelChatElement, selector: string) =>
	element.shadowRoot?.querySelector<HTMLElement>(selector) ?? null;

// [Claude] The window is mounted on the first open (a lazily loaded chunk) and hidden with v-show afterwards.
const isWindowShown = (element: WebitelChatElement) => {
	const window = find(element, '.widget-window');
	return !!window && window.style.display !== 'none';
};

// [Claude] Collects the widget's DOM events where a site would listen: on document, outside the shadow root.
const listen = (...names: WebitelChatEvent[]) => {
	const events: CustomEvent[] = [];
	const record = (event: Event) => events.push(event as CustomEvent);
	for (const name of names) {
		document.addEventListener(name, record);
	}
	return {
		events,
		stop: () => {
			for (const name of names) {
				document.removeEventListener(name, record);
			}
		},
	};
};

describe('<webitel-chat>', () => {
	beforeAll(() => {
		defineWebitelChat();
	});

	afterEach(() => {
		document.body.replaceChildren();
	});

	it('renders the launcher inside its shadow root, not on the page', async () => {
		const element = await mount();

		expect(find(element, '.widget-launcher')).not.toBeNull();
		expect(document.querySelector('.widget-launcher')).toBeNull();
		expect(isWindowShown(element)).toBe(false);
	});

	it('opens and closes the window and tells the page', async () => {
		const element = await mount();
		const { events, stop } = listen(
			WebitelChatEvent.OPEN,
			WebitelChatEvent.CLOSE,
		);

		element.open();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(true));
		element.close();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(false));
		element.toggle();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(true));
		stop();

		expect(events.map((event) => event.type)).toEqual([
			WebitelChatEvent.OPEN,
			WebitelChatEvent.CLOSE,
			WebitelChatEvent.OPEN,
		]);
		expect(events.every((event) => event.bubbles && event.composed)).toBe(true);
	});

	it('opens from the launcher, hides it while open and closes from the window', async () => {
		const element = await mount();
		const isLauncherShown = () =>
			find(element, '.widget-launcher')?.style.display !== 'none';

		find(element, '.widget-launcher')?.click();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(true));
		expect(isLauncherShown()).toBe(false);
		find(element, '.widget-window__header .wt-button')?.click();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(false));
		expect(isLauncherShown()).toBe(true);
	});

	it('shows the unread count on the launcher and reports it', async () => {
		const fake = createFakeClient();
		const element = await mount(fake.client);
		const { events, stop } = listen(WebitelChatEvent.UNREAD);

		fake.setChat({
			...EMPTY_CHAT,
			messages: [
				createMessage(1),
				createMessage(2),
				createMessage(3, 'bot'),
			],
		});
		await vi.waitFor(() =>
			expect(
				find(element, '.widget-launcher__badge')?.textContent?.trim(),
			).toBe('3'),
		);
		stop();

		expect(events.map((event) => event.detail)).toEqual([
			{
				count: 3,
			},
		]);
	});

	it('caps the badge at 99+', async () => {
		const fake = createFakeClient();
		const element = await mount(fake.client);

		fake.setChat({
			...EMPTY_CHAT,
			messages: Array.from(
				{
					length: 120,
				},
				(_, index) => createMessage(index + 1),
			),
		});

		await vi.waitFor(() =>
			expect(
				find(element, '.widget-launcher__badge')?.textContent?.trim(),
			).toBe('99+'),
		);
	});

	it('passes new messages on as a message event', async () => {
		const fake = createFakeClient();
		await mount(fake.client);
		const { events, stop } = listen(WebitelChatEvent.MESSAGE);
		const message = createMessage(7);

		fake.emit('message', message);
		stop();

		expect(events.map((event) => event.detail)).toEqual([
			{
				message,
			},
		]);
	});
});
