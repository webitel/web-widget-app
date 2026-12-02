import {
	createClient,
	createRecaptchaProvider,
} from '@webitel/web-widget-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeClient } from '../test/fake-client';
import {
	WEBITEL_WEB_WIDGET_TAG,
	type WebitelWebWidgetElement,
} from './element';
import { init } from './init';

vi.mock('@webitel/web-widget-core', async (importOriginal) => ({
	...(await importOriginal<typeof import('@webitel/web-widget-core')>()),
	createClient: vi.fn(),
	createRecaptchaProvider: vi.fn(() => ({
		getToken: async () => 'captcha-token',
	})),
}));

const CLIENT = {
	baseUrl: 'https://example.webitel.com',
	channelId: 'widget-channel',
	issuer: 'https://example.com',
};

describe('init', () => {
	let fake: ReturnType<typeof createFakeClient>;

	beforeEach(() => {
		fake = createFakeClient();
		vi.mocked(createClient).mockReturnValue(fake.client);
	});

	afterEach(() => {
		vi.clearAllMocks();
		document.body.replaceChildren();
	});

	it('creates a guest client from the issuer and connects', async () => {
		const widget = init({
			client: CLIENT,
		});
		await widget.ready;

		expect(createClient).toHaveBeenCalledWith({
			baseUrl: CLIENT.baseUrl,
			channelId: CLIENT.channelId,
			auth: {
				issuer: CLIENT.issuer,
			},
		});
		expect(createRecaptchaProvider).not.toHaveBeenCalled();
		expect(fake.client.connect).toHaveBeenCalledOnce();
		expect(widget.client).toBe(fake.client);
	});

	it('adds a captcha provider only when given a site key', () => {
		init({
			client: {
				...CLIENT,
				recaptchaSiteKey: 'site-key',
			},
		});

		expect(createRecaptchaProvider).toHaveBeenCalledWith('site-key');
		expect(vi.mocked(createClient).mock.calls[0]?.[0]).toHaveProperty(
			'captcha.provider',
		);
	});

	it('adds <webitel-web-widget> to the page with the client and language', () => {
		const widget = init({
			client: CLIENT,
			ui: {
				language: 'uk',
			},
		});
		const element = document.querySelector<WebitelWebWidgetElement>(
			WEBITEL_WEB_WIDGET_TAG,
		);

		expect(element).toBe(widget.element);
		expect(element?.client).toBe(fake.client);
		expect(element?.language).toBe('uk');
		expect(element?.loadWebitelFonts).toBe(true);
	});

	it('passes loadWebitelFonts false on to the element', () => {
		const widget = init({
			client: CLIENT,
			ui: {
				loadWebitelFonts: false,
			},
		});

		expect(widget.element.loadWebitelFonts).toBe(false);
	});

	it('rejects `ready` with the error from connecting', async () => {
		const error = new Error('network');
		vi.mocked(fake.client.connect).mockRejectedValueOnce(error);

		await expect(
			init({
				client: CLIENT,
			}).ready,
		).rejects.toBe(error);
	});

	it('removes the widget and disconnects on destroy', () => {
		const widget = init({
			client: CLIENT,
		});

		widget.destroy();

		expect(document.querySelector(WEBITEL_WEB_WIDGET_TAG)).toBeNull();
		expect(fake.client.disconnect).toHaveBeenCalledOnce();
	});
});
