import WtButton from '@webitel/ui-sdk/components/wt-button/wt-button.vue';
import WebitelUiLean from '@webitel/ui-sdk/lean';
import { en } from 'primelocale/js/en.js';
import Tooltip from 'primevue/tooltip';
import type { App } from 'vue';

// [Claude] Only the ui-sdk components the widget renders directly. Their children come with them: ui-sdk components the widget uses import what they render (WtButton → WtLoader, PButton). An older ui-sdk component that still renders a child by global name needs that child here too; Vue warns in dev when one is missing.
export const installUi = (app: App): void => {
	app.use(WebitelUiLean, {
		components: {
			WtButton,
		},
		directives: {
			tooltip: Tooltip,
		},
		locale: en,
	});
};
