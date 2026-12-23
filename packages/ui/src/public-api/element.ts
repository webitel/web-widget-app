import type { WebWidgetClient } from '@webitel/web-widget-core';
import { defineCustomElement } from 'vue';
import { installUi } from '../app/install-ui';
import TheApp from '../app/the-app.vue';

export const WEBITEL_WEB_WIDGET_TAG = 'webitel-web-widget';

export type WebitelWebWidgetProps = {
	client: WebWidgetClient | null;
	/** The widget's own fonts (site script). `false`: none is declared or downloaded, and text uses the browser's default sans-serif. Default `true`. Also settable as the `load-fonts` attribute (`load-fonts="false"`). Read when the element is added to the page. */
	loadFonts: boolean;
};

export type WebitelWebWidgetMethods = {
	/** Shows the chat window. */
	open(): void;
	/** Hides the chat window. */
	close(): void;
	toggle(): void;
};

// [Claude] Public types stay free of Vue's, because Vue is bundled and sites using the npm package don't have it installed.
export type WebitelWebWidgetElement = HTMLElement &
	WebitelWebWidgetProps &
	WebitelWebWidgetMethods;

// [Claude] Vue's custom element instead of a hand-written one: it adds every component's styles (compiled in custom-element mode, see vite.config.ts) into the shadow root, including components that load later. Vue adds the root component's exposed methods (open/close/toggle) to the element when it mounts; its types don't describe that, hence the assertion.
export const WebitelWebWidgetElement = defineCustomElement(TheApp, {
	configureApp: installUi,
}) as unknown as new () => WebitelWebWidgetElement;

export function defineWebitelWebWidget(
	tagName: string = WEBITEL_WEB_WIDGET_TAG,
): void {
	if (!customElements.get(tagName)) {
		customElements.define(tagName, class extends WebitelWebWidgetElement {});
	}
}
