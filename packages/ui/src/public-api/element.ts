import type { WebWidgetClient } from '@webitel/web-widget-core';
import { type App, defineCustomElement } from 'vue';
import { I18nInjectionKey } from 'vue-i18n';
import { createWidgetI18n } from '../app/locale/i18n';
import {
	plugin as WebitelUi,
	options as WebitelUiOptions,
} from '../app/plugins/ui-sdk-lean';
import TheApp from '../app/the-app.vue';
import type { WebitelWebWidgetEventMap } from './events';

export const WEBITEL_WEB_WIDGET_TAG = 'webitel-web-widget';

export type WebitelWebWidgetProps = {
	/** The core client the widget shows. Can be set, replaced or cleared at any time: the widget stops following the old client and switches to the new one. `init()` sets it; sites with their own client set it themselves. */
	client: WebWidgetClient | null;
	/** Interface language (`uk`, `en`, `ru`, `es`, `kz`, `pl`, `ro`, `uz`, `vi`). Without it: the page's `<html lang>`, then the browser's language, then English. Also settable as the `language` attribute. */
	language: string | null;
	/** Webitel's fonts (Montserrat, Work Sans), loaded by the site script only; with the npm package the site imports `@webitel/web-widget-ui/fonts.css`, or doesn't. `false`: none is declared or downloaded, and text uses the browser's default sans-serif. Default `true`. Also settable as the `load-webitel-fonts` attribute (`load-webitel-fonts="false"`). Read when the element is added to the page. */
	loadWebitelFonts: boolean;
};

export type WebitelWebWidgetMethods = {
	/** Shows the chat window. Resolves once it has rendered: the first time, its code downloads first. */
	open(): Promise<void>;
	/** Hides the chat window. Resolves once it is hidden, after its closing animation. */
	close(): Promise<void>;
	/** `open()` or `close()`, whichever applies. */
	toggle(): Promise<void>;
};

// [Claude] Public types stay free of Vue's, because Vue is bundled and sites using the npm package don't have it installed.
export interface WebitelWebWidgetElement
	extends HTMLElement,
		WebitelWebWidgetProps,
		WebitelWebWidgetMethods {
	// [Claude] The widget's own events first, with their `detail` (WebitelWebWidgetEventMap), the same way the DOM types its elements' events; `close` then is the widget's, not <dialog>'s. Any other event name falls through to the usual signature.
	addEventListener<K extends keyof WebitelWebWidgetEventMap>(
		type: K,
		listener: (
			this: WebitelWebWidgetElement,
			event: CustomEvent<WebitelWebWidgetEventMap[K]>,
		) => void,
		options?: boolean | AddEventListenerOptions,
	): void;
	addEventListener(
		type: string,
		listener: EventListenerOrEventListenerObject,
		options?: boolean | AddEventListenerOptions,
	): void;
	removeEventListener<K extends keyof WebitelWebWidgetEventMap>(
		type: K,
		listener: (
			this: WebitelWebWidgetElement,
			event: CustomEvent<WebitelWebWidgetEventMap[K]>,
		) => void,
		options?: boolean | EventListenerOptions,
	): void;
	removeEventListener(
		type: string,
		listener: EventListenerOrEventListenerObject,
		options?: boolean | EventListenerOptions,
	): void;
}

// [Claude] The widget's Vue app setup, like main.ts in the other apps: i18n first, then ui-sdk.
const configureApp = (app: App): void => {
	const i18n = createWidgetI18n();
	app.use(i18n);
	// [Claude] Inside a custom element, useI18n() and <i18n-t> look the instance up by this key instead of the one app.use() registers.
	app.provide(I18nInjectionKey, i18n);
	app.use(WebitelUi, WebitelUiOptions);
};

// [Claude] Vue's custom element instead of a hand-written one: it adds every component's styles (compiled in custom-element mode, see vite.config.ts) into the shadow root, including components that load later. Vue adds the root component's exposed methods (open/close/toggle) to the element when it mounts; its types don't describe that, hence the assertion.
export const WebitelWebWidgetElement = defineCustomElement(TheApp, {
	configureApp,
}) as unknown as new () => WebitelWebWidgetElement;

export function defineWebitelWebWidget(
	tagName: string = WEBITEL_WEB_WIDGET_TAG,
): void {
	if (!customElements.get(tagName)) {
		customElements.define(tagName, class extends WebitelWebWidgetElement {});
	}
}
