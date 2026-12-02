import {
	afterEach,
	beforeAll,
	describe,
	expect,
	expectTypeOf,
	it,
	vi,
} from 'vitest';
import {
	createFakeClient,
	createMessage,
	EMPTY_CHAT,
} from '../test/fake-client';
import {
	defineWebitelWidget,
	WEBITEL_WIDGET_TAG,
	type WebitelWidgetElement,
} from './element';
import { WebitelWidgetEvent } from './events';

const mount = async (
	client?: WebitelWidgetElement['client'],
	props: Partial<WebitelWidgetElement> = {},
) => {
	const element = document.createElement(
		WEBITEL_WIDGET_TAG,
	) as WebitelWidgetElement;
	if (client) {
		element.client = client;
	}
	Object.assign(element, props);
	document.body.append(element);
	await vi.waitFor(() => {
		expect(
			element.shadowRoot?.querySelector('.widget-launcher'),
		).not.toBeNull();
	});
	return element;
};

const find = (element: WebitelWidgetElement, selector: string) =>
	element.shadowRoot?.querySelector<HTMLElement>(selector) ?? null;

// [Claude] The window is mounted on the first open (a lazily loaded chunk) and hidden with v-show afterwards.
const isWindowShown = (element: WebitelWidgetElement) => {
	const window = find(element, '.widget-window');
	return !!window && window.style.display !== 'none';
};

// [Claude] Collects the widget's DOM events where a site would listen: on document, outside the shadow root.
const listen = (...names: WebitelWidgetEvent[]) => {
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

describe('<webitel-widget>', () => {
	beforeAll(() => {
		defineWebitelWidget();
	});

	afterEach(() => {
		document.body.replaceChildren();
		document.head.replaceChildren();
	});

	it('declares its fonts on the page, or none with loadFonts false', async () => {
		// [Claude] The dev server's font path; without it (npm package) the widget declares no fonts anyway.
		vi.stubEnv('DEV', true);
		const fontsStyle = () =>
			document.head.querySelector('style[data-webitel-widget-fonts]');

		await mount(undefined, {
			loadFonts: false,
		});
		expect(fontsStyle()).toBeNull();

		await mount();
		expect(fontsStyle()).not.toBeNull();
		vi.unstubAllEnvs();
	});

	it('reads load-fonts="false" from the HTML as off', async () => {
		vi.stubEnv('DEV', true);
		const element = document.createElement(WEBITEL_WIDGET_TAG);
		element.setAttribute('load-fonts', 'false');
		document.body.append(element);
		await vi.waitFor(() => {
			expect(
				element.shadowRoot?.querySelector('.widget-launcher'),
			).not.toBeNull();
		});

		expect(
			document.head.querySelector('style[data-webitel-widget-fonts]'),
		).toBeNull();
		vi.unstubAllEnvs();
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
			WebitelWidgetEvent.OPEN,
			WebitelWidgetEvent.CLOSE,
		);

		element.open();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(true));
		element.close();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(false));
		element.toggle();
		await vi.waitFor(() => expect(isWindowShown(element)).toBe(true));
		stop();

		expect(events.map((event) => event.type)).toEqual([
			WebitelWidgetEvent.OPEN,
			WebitelWidgetEvent.CLOSE,
			WebitelWidgetEvent.OPEN,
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
		const { events, stop } = listen(WebitelWidgetEvent.UNREAD);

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
		const { events, stop } = listen(WebitelWidgetEvent.MESSAGE);
		const message = createMessage(7);

		fake.emit('message', message);
		stop();

		expect(events.map((event) => event.detail)).toEqual([
			{
				message,
			},
		]);
	});

	// [Claude] Checked by the typecheck, not at runtime: a site's listener gets the event's `detail` typed, without casting.
	it('types the detail of its events for listeners', () => {
		const element = document.createElement(
			WEBITEL_WIDGET_TAG,
		) as WebitelWidgetElement;

		element.addEventListener(WebitelWidgetEvent.UNREAD, (event) => {
			expectTypeOf(event.detail.count).toEqualTypeOf<number>();
		});
		element.addEventListener(WebitelWidgetEvent.CLOSE, (event) => {
			expectTypeOf(event.detail).toEqualTypeOf<undefined>();
		});
		element.addEventListener('click', (event) => {
			expectTypeOf(event).toEqualTypeOf<Event>();
		});
	});
});
