import type { WebWidgetClient } from '@webitel/web-widget-core';
import { type App, defineCustomElement } from 'vue';
import { I18nInjectionKey } from 'vue-i18n';
import { createWidgetI18n } from '../app/locale/i18n';
import {
	plugin as WebitelUi,
	options as WebitelUiOptions,
} from '../app/plugins/ui-sdk-lean';
import TheApp from '../app/the-app.vue';
import type { WebitelWidgetEventMap } from './events';

export const WEBITEL_WIDGET_TAG = 'webitel-widget';

export type WebitelWidgetProps = {
	client: WebWidgetClient | null;
	/** Interface language (`uk`, `en`, `ru`, `es`, `kz`, `pl`, `ro`, `uz`, `vi`). Without it: the page's `<html lang>`, then the browser's languages, then English. Also settable as the `language` attribute. */
	language: string | null;
	/** The widget's own fonts (site script). `false`: none is declared or downloaded, and text uses the browser's default sans-serif. Default `true`. Also settable as the `load-fonts` attribute (`load-fonts="false"`). Read when the element is added to the page. */
	loadFonts: boolean;
};

export type WebitelWidgetMethods = {
	/** Shows the chat window. */
	open(): void;
	/** Hides the chat window. */
	close(): void;
	toggle(): void;
};

// [Claude] Public types stay free of Vue's, because Vue is bundled and sites using the npm package don't have it installed.
export interface WebitelWidgetElement
	extends HTMLElement,
		WebitelWidgetProps,
		WebitelWidgetMethods {
	// [Claude] The widget's own events first, with their `detail` (WebitelWidgetEventMap), the same way the DOM types its elements' events; `close` then is the widget's, not <dialog>'s. Any other event name falls through to the usual signature.
	addEventListener<K extends keyof WebitelWidgetEventMap>(
		type: K,
		listener: (
			this: WebitelWidgetElement,
			event: CustomEvent<WebitelWidgetEventMap[K]>,
		) => void,
		options?: boolean | AddEventListenerOptions,
	): void;
	addEventListener(
		type: string,
		listener: EventListenerOrEventListenerObject,
		options?: boolean | AddEventListenerOptions,
	): void;
	removeEventListener<K extends keyof WebitelWidgetEventMap>(
		type: K,
		listener: (
			this: WebitelWidgetElement,
			event: CustomEvent<WebitelWidgetEventMap[K]>,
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
export const WebitelWidgetElement = defineCustomElement(TheApp, {
	configureApp,
}) as unknown as new () => WebitelWidgetElement;

export function defineWebitelWidget(
	tagName: string = WEBITEL_WIDGET_TAG,
): void {
	if (!customElements.get(tagName)) {
		customElements.define(tagName, class extends WebitelWidgetElement {});
	}
}
