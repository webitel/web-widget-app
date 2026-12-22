import {
	createClient,
	createRecaptchaProvider,
	type WebWidgetClient,
} from '@webitel/web-widget-core';
import { setLoadFonts } from '../fonts/install-fonts';
import {
	defineWebitelWebWidget,
	WEBITEL_WEB_WIDGET_TAG,
	type WebitelWebWidgetElement,
} from './element';

export type WebitelWebWidgetOptions = {
	/** Webitel host, e.g. `https://example.webitel.com`. */
	baseUrl: string;
	/** The widget's channel. */
	channelId: string;
	/** The Application's identity issuer (Admin). Visitors chat as guests: core creates and keeps a guest ID and gets its token with this issuer. */
	issuer: string;
	/** reCAPTCHA site key, if the Application requires a captcha before issuing a guest token. */
	recaptchaSiteKey?: string;
	/** Load the widget's own fonts (site script). `false`: none is declared or downloaded, and text uses the browser's default sans-serif. Default `true`. */
	loadFonts?: boolean;
};

export type WebitelWebWidget = {
	/** The core client, for anything the widget doesn't expose itself. */
	client: WebWidgetClient;
	element: WebitelWebWidgetElement;
	/** Resolves once connected; rejects with core's error if connecting fails. */
	ready: Promise<void>;
	open(): void;
	close(): void;
	toggle(): void;
	/** Removes the widget from the page and disconnects. */
	destroy(): void;
};

// [Claude] One call for sites without a bundler: creates a guest core client, adds `<webitel-web-widget>` to the page and connects. Only what this version needs: no signed-in visitors, no custom storage or placement. Sites that need more of core create the client themselves and set it on the element. Events come from `widget.element` (see WebitelWebWidgetEventMap).
export const init = ({
	baseUrl,
	channelId,
	issuer,
	recaptchaSiteKey,
	loadFonts = true,
}: WebitelWebWidgetOptions): WebitelWebWidget => {
	// [Claude] Before the element is added: it declares the fonts when it mounts.
	setLoadFonts(loadFonts);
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
