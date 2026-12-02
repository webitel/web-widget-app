import WebitelUiLean, {
	type WebitelUiLeanInstallOptions,
} from '@webitel/ui-sdk/lean';
import { en } from 'primelocale/js/en.js';
import Tooltip from 'primevue/tooltip';

// [Claude] ui-sdk's lean plugin: PrimeVue with the Webitel theme, its English texts (the root component switches them to the widget's language) and the tooltip directive. No components are registered globally: the widget's components import the ui-sdk components they render, and those import their own children.
export const plugin = WebitelUiLean;
export const options: WebitelUiLeanInstallOptions = {
	directives: {
		tooltip: Tooltip,
	},
	locale: en,
};
