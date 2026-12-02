import type { WebWidgetClient } from '@webitel/web-widget-core';
import { type App, defineCustomElement } from 'vue';
import { I18nInjectionKey } from 'vue-i18n';
import { createWidgetI18n } from '../app/locale/i18n';
import {
	plugin as WebitelUi,
	options as WebitelUiOptions,
} from '../app/plugins/ui-sdk-lean';
import TheApp from '../app/the-app.vue';

export const WEBITEL_CHAT_TAG = 'webitel-chat';

export type WebitelChatProps = {
	client: WebWidgetClient | null;
	/** Interface language (`uk`, `en`, `ru`, `es`, `kz`, `pl`, `ro`, `uz`, `vi`). Without it: the page's `<html lang>`, then the browser's languages, then English. Also settable as the `language` attribute. */
	language: string | null;
};

export type WebitelChatMethods = {
	/** Shows the chat window. */
	open(): void;
	/** Hides the chat window. */
	close(): void;
	toggle(): void;
};

// [Claude] Public types stay free of Vue's, because Vue is bundled and sites using the npm package don't have it installed.
export type WebitelChatElement = HTMLElement &
	WebitelChatProps &
	WebitelChatMethods;

// [Claude] The widget's Vue app setup, like main.ts in the other apps: i18n first, then ui-sdk.
const configureApp = (app: App): void => {
	const i18n = createWidgetI18n();
	app.use(i18n);
	// [Claude] Inside a custom element, useI18n() and <i18n-t> look the instance up by this key instead of the one app.use() registers.
	app.provide(I18nInjectionKey, i18n);
	app.use(WebitelUi, WebitelUiOptions);
};

// [Claude] Vue's custom element instead of a hand-written one: it adds every component's styles (compiled in custom-element mode, see vite.config.ts) into the shadow root, including components that load later. Vue adds the root component's exposed methods (open/close/toggle) to the element when it mounts; its types don't describe that, hence the assertion.
export const WebitelChatElement = defineCustomElement(TheApp, {
	configureApp,
}) as unknown as new () => WebitelChatElement;

export function defineWebitelChat(tagName: string = WEBITEL_CHAT_TAG): void {
	if (!customElements.get(tagName)) {
		customElements.define(tagName, class extends WebitelChatElement {});
	}
}
