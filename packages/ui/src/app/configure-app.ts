import type { App } from 'vue';
import { I18nInjectionKey } from 'vue-i18n';
import { createWidgetI18n } from './locale/i18n';
import {
	plugin as WebitelUi,
	options as WebitelUiOptions,
} from './plugins/ui-sdk-lean';

// [Claude] The widget's Vue app setup, like main.ts in the other apps: i18n first, then ui-sdk. Run by <webitel-web-widget> for each element it creates (public-api/element.ts).
export const configureApp = (app: App): void => {
	const i18n = createWidgetI18n();
	app.use(i18n);
	// [Claude] Inside a custom element, useI18n() and <i18n-t> look the instance up by this key instead of the one app.use() registers.
	app.provide(I18nInjectionKey, i18n);
	app.use(WebitelUi, WebitelUiOptions);
};
