import {
	createClient,
	createRecaptchaProvider,
} from '@webitel/web-widget-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeClient } from '../test/fake-client';
import { WEBITEL_WIDGET_TAG, type WebitelWidgetElement } from './element';
import { init } from './init';

vi.mock('@webitel/web-widget-core', async (importOriginal) => ({
	...(await importOriginal<typeof import('@webitel/web-widget-core')>()),
	createClient: vi.fn(),
	createRecaptchaProvider: vi.fn(() => ({
		getToken: async () => 'captcha-token',
	})),
}));

const OPTIONS = {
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
		const widget = init(OPTIONS);
		await widget.ready;

		expect(createClient).toHaveBeenCalledWith({
			baseUrl: OPTIONS.baseUrl,
			channelId: OPTIONS.channelId,
			auth: {
				issuer: OPTIONS.issuer,
			},
		});
		expect(createRecaptchaProvider).not.toHaveBeenCalled();
		expect(fake.client.connect).toHaveBeenCalledOnce();
		expect(widget.client).toBe(fake.client);
	});

	it('adds a captcha provider only when given a site key', () => {
		init({
			...OPTIONS,
			recaptchaSiteKey: 'site-key',
		});

		expect(createRecaptchaProvider).toHaveBeenCalledWith('site-key');
		expect(vi.mocked(createClient).mock.calls[0]?.[0]).toHaveProperty(
			'captcha.provider',
		);
	});

	it('adds <webitel-widget> to the page with the client and language', () => {
		const widget = init({
			...OPTIONS,
			language: 'uk',
		});
		const element =
			document.querySelector<WebitelWidgetElement>(WEBITEL_WIDGET_TAG);

		expect(element).toBe(widget.element);
		expect(element?.client).toBe(fake.client);
		expect(element?.language).toBe('uk');
		expect(element?.loadFonts).toBe(true);
	});

	it('passes loadFonts false on to the element', () => {
		const widget = init({
			...OPTIONS,
			loadFonts: false,
		});

		expect(widget.element.loadFonts).toBe(false);
	});

	it('rejects `ready` with the error from connecting', async () => {
		const error = new Error('network');
		vi.mocked(fake.client.connect).mockRejectedValueOnce(error);

		await expect(init(OPTIONS).ready).rejects.toBe(error);
	});

	it('removes the widget and disconnects on destroy', () => {
		const widget = init(OPTIONS);

		widget.destroy();

		expect(document.querySelector(WEBITEL_WIDGET_TAG)).toBeNull();
		expect(fake.client.disconnect).toHaveBeenCalledOnce();
	});
});
