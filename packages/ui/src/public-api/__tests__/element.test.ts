import { nextTick } from 'vue';
import {
	createFakeClient,
	createMessage,
	EMPTY_CHAT,
} from '../../../tests/fake-client';
import {
	defineWebitelWebWidget,
	WEBITEL_WEB_WIDGET_TAG,
	type WebitelWebWidgetElement,
} from '../element';
import { WebitelWebWidgetEvent } from '../events';

const mount = async (
	client?: WebitelWebWidgetElement['client'],
	props: Partial<WebitelWebWidgetElement> = {},
) => {
	const element = document.createElement(
		WEBITEL_WEB_WIDGET_TAG,
	) as WebitelWebWidgetElement;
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

const find = (element: WebitelWebWidgetElement, selector: string) =>
	element.shadowRoot?.querySelector<HTMLElement>(selector) ?? null;

// [Claude] The window is mounted on the first open (a lazily loaded chunk) and hidden with v-show afterwards.
const isWindowShown = (element: WebitelWebWidgetElement) => {
	const window = find(element, '.widget-window');
	return !!window && window.style.display !== 'none';
};

// [Claude] Collects the widget's DOM events where a site would listen: on document, outside the shadow root.
const listen = (...names: WebitelWebWidgetEvent[]) => {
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

describe('<webitel-web-widget>', () => {
	beforeAll(() => {
		defineWebitelWebWidget();
	});

	afterEach(() => {
		document.body.replaceChildren();
		document.head.replaceChildren();
	});

	it('declares its fonts on the page, or none with loadWebitelFonts false', async () => {
		// [Claude] The dev server's font path; without it (npm package) the widget declares no fonts anyway.
		vi.stubEnv('DEV', true);
		const fontsStyle = () =>
			document.head.querySelector('style[data-webitel-web-widget-fonts]');

		await mount(undefined, {
			loadWebitelFonts: false,
		});
		expect(fontsStyle()).toBeNull();

		await mount();
		expect(fontsStyle()).not.toBeNull();
		vi.unstubAllEnvs();
	});

	it('reads load-webitel-fonts="false" from the HTML as off', async () => {
		vi.stubEnv('DEV', true);
		const element = document.createElement(WEBITEL_WEB_WIDGET_TAG);
		element.setAttribute('load-webitel-fonts', 'false');
		document.body.append(element);
		await vi.waitFor(() => {
			expect(
				element.shadowRoot?.querySelector('.widget-launcher'),
			).not.toBeNull();
		});

		expect(
			document.head.querySelector('style[data-webitel-web-widget-fonts]'),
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
			WebitelWebWidgetEvent.Open,
			WebitelWebWidgetEvent.Close,
		);

		await element.open();
		expect(isWindowShown(element)).toBe(true);
		await element.close();
		expect(isWindowShown(element)).toBe(false);
		await element.toggle();
		expect(isWindowShown(element)).toBe(true);
		stop();

		expect(events.map((event) => event.type)).toEqual([
			WebitelWebWidgetEvent.Open,
			WebitelWebWidgetEvent.Close,
			WebitelWebWidgetEvent.Open,
		]);
		expect(events.every((event) => event.bubbles && event.composed)).toBe(true);
	});

	it('resolves open() once the window has rendered and close() once it is hidden', async () => {
		const element = await mount();

		// [Claude] No waiting in between: the first open has to download the window's code before it resolves.
		await element.open();
		expect(isWindowShown(element)).toBe(true);
		await element.close();
		expect(isWindowShown(element)).toBe(false);
		await element.toggle();
		expect(isWindowShown(element)).toBe(true);
		await element.toggle();
		expect(isWindowShown(element)).toBe(false);
	});

	it('settles close() called before the window has rendered', async () => {
		const element = await mount();

		const opening = element.open();
		await element.close();
		await opening;

		expect(isWindowShown(element)).toBe(false);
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
		const { events, stop } = listen(WebitelWebWidgetEvent.Unread);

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

	it('reports the messages of a swapped client, not of the old one', async () => {
		const first = createFakeClient();
		const second = createFakeClient();
		const element = await mount(first.client);
		const { events, stop } = listen(WebitelWebWidgetEvent.Message);

		element.client = second.client;
		await nextTick();
		first.emit('message', createMessage(1));
		second.emit('message', createMessage(2));
		stop();

		expect(events.map((event) => event.detail.message.id)).toEqual([
			createMessage(2).id,
		]);
	});

	it('passes new messages on as a message event', async () => {
		const fake = createFakeClient();
		await mount(fake.client);
		const { events, stop } = listen(WebitelWebWidgetEvent.Message);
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
			WEBITEL_WEB_WIDGET_TAG,
		) as WebitelWebWidgetElement;

		element.addEventListener(WebitelWebWidgetEvent.Unread, (event) => {
			expectTypeOf(event.detail.count).toEqualTypeOf<number>();
		});
		element.addEventListener(WebitelWebWidgetEvent.Close, (event) => {
			expectTypeOf(event.detail).toEqualTypeOf<undefined>();
		});
		element.addEventListener('click', (event) => {
			expectTypeOf(event).toEqualTypeOf<Event>();
		});
	});
});
