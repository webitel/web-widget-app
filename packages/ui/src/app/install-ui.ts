import WebitelUiLean from '@webitel/ui-sdk/lean';
import { en } from 'primelocale/js/en.js';
import Tooltip from 'primevue/tooltip';
import type { App } from 'vue';

// [Claude] PrimeVue with the Webitel theme, one PrimeVue locale and the tooltip directive. No components are registered globally: the widget's components import the ui-sdk components they render, and those import their own children.
export const installUi = (app: App): void => {
	app.use(WebitelUiLean, {
		directives: {
			tooltip: Tooltip,
		},
		locale: en,
	});
};
