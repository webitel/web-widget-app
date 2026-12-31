import WebitelUiLean from '@webitel/ui-sdk/lean';
import { en } from 'primelocale/js/en.js';
import Tooltip from 'primevue/tooltip';
import type { App } from 'vue';
import { I18nInjectionKey } from 'vue-i18n';
import { createWidgetI18n } from '../i18n';
import icons from './icons';

// [Claude] The widget's i18n, then PrimeVue with the Webitel theme, its English texts (the root component switches them to the widget's language), the tooltip directive and the widget's icons. No components are registered globally: the widget's components import the ui-sdk components they render, and those import their own children.
export const installUi = (app: App): void => {
	const i18n = createWidgetI18n();
	app.use(i18n);
	// [Claude] Inside a custom element, useI18n() and <i18n-t> look the instance up by this key instead of the one app.use() registers.
	app.provide(I18nInjectionKey, i18n);
	app.use(WebitelUiLean, {
		directives: {
			tooltip: Tooltip,
		},
		icons,
		locale: en,
	});
};
