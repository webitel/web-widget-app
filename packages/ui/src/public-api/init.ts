import {
	createClient,
	createRecaptchaProvider,
	type WebWidgetClient,
} from '@webitel/web-widget-core';
import {
	defineWebitelWebWidget,
	WEBITEL_WEB_WIDGET_TAG,
	type WebitelWebWidgetElement,
} from './element';

/** What `init()` passes to core's `createClient`. */
export type WebitelWebWidgetClientOptions = {
	/** Webitel host, e.g. `https://example.webitel.com`. */
	baseUrl: string;
	/** The widget's channel. */
	channelId: string;
	/** The Application's identity issuer (Admin). Visitors chat as guests: core creates and keeps a guest ID and gets its token with this issuer. */
	issuer: string;
	/** reCAPTCHA site key, if the Application requires a captcha before issuing a guest token. */
	recaptchaSiteKey?: string;
};

/** What `init()` sets on `<webitel-web-widget>`. */
export type WebitelWebWidgetUiOptions = {
	/** Interface language (`uk`, `en`, …). Without it: the page's `<html lang>`, then the browser's languages, then English. */
	language?: string;
	/** Load the widget's own fonts (Webitel's Montserrat and Work Sans) next to the site script. `false`: none is declared or downloaded, and text uses the browser's default sans-serif. Default `true`. The npm package never loads them itself: there the site imports `@webitel/web-widget-ui/fonts.css`, or doesn't. */
	loadWebitelFonts?: boolean;
};

// [Claude] Two groups, so it's clear which options go to core and which to the widget; each grows separately (signed-in visitors and variables on the client side, theming on the ui side).
export type WebitelWebWidgetOptions = {
	client: WebitelWebWidgetClientOptions;
	ui?: WebitelWebWidgetUiOptions;
};

export type WebitelWebWidget = {
	/** The core client, for anything the widget doesn't expose itself. */
	client: WebWidgetClient;
	element: WebitelWebWidgetElement;
	/** Resolves once connected; rejects with core's error if connecting fails. */
	ready: Promise<void>;
	/** Same as the element's: resolves once the window has rendered. */
	open(): Promise<void>;
	/** Same as the element's: resolves once the window is hidden. */
	close(): Promise<void>;
	toggle(): Promise<void>;
	/** Removes the widget from the page and disconnects. */
	destroy(): void;
};

// [Claude] One call for sites without a bundler: creates a guest core client, adds `<webitel-web-widget>` to the page and connects. Only what this version needs: no signed-in visitors, no custom storage or placement. Sites that need more of core create the client themselves and set it on the element. Events come from `widget.element` (see WebitelWebWidgetEventMap).
export const init = ({
	client: { baseUrl, channelId, issuer, recaptchaSiteKey },
	ui: { language, loadWebitelFonts = true } = {},
}: WebitelWebWidgetOptions): WebitelWebWidget => {
	defineWebitelWebWidget();
	const client = createClient({
		baseUrl,
		channelId,
		auth: {
			issuer,
		},
		...(recaptchaSiteKey && {
			captcha: {
				provider: createRecaptchaProvider(recaptchaSiteKey),
			},
		}),
	});
	const element = document.createElement(
		WEBITEL_WEB_WIDGET_TAG,
	) as WebitelWebWidgetElement;
	element.client = client;
	if (language) {
		element.language = language;
	}
	element.loadWebitelFonts = loadWebitelFonts;
	document.body.append(element);

	return {
		client,
		element,
		ready: client.connect(),
		open: () => element.open(),
		close: () => element.close(),
		toggle: () => element.toggle(),
		destroy: () => {
			element.remove();
			client.disconnect();
		},
	};
};
