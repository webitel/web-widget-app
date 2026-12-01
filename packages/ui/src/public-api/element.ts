import type { WebWidgetClient } from '@webitel/web-widget-core';
import { defineCustomElement } from 'vue';
import { installUi } from '../app/install-ui';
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

// [Claude] Vue's custom element instead of a hand-written one: it adds every component's styles (compiled in custom-element mode, see vite.config.ts) into the shadow root, including components that load later. Vue adds the root component's exposed methods (open/close/toggle) to the element when it mounts; its types don't describe that, hence the assertion.
export const WebitelChatElement = defineCustomElement(TheApp, {
	configureApp: installUi,
}) as unknown as new () => WebitelChatElement;

export function defineWebitelChat(tagName: string = WEBITEL_CHAT_TAG): void {
	if (!customElements.get(tagName)) {
		customElements.define(tagName, class extends WebitelChatElement {});
	}
}
