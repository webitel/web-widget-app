import WebitelUiLean, {
	type WebitelUiLeanInstallOptions,
} from '@webitel/ui-sdk/lean';
import { en } from 'primelocale/js/en.js';
import Tooltip from 'primevue/tooltip';
import icons from '../../assets/icons/sprite';

// [Claude] ui-sdk's lean plugin: PrimeVue with the Webitel theme, its English texts (the root component switches them to the widget's language), the tooltip directive and the widget's icons. No components are registered globally: the widget's components import the ui-sdk components they render, and those import their own children.
export const plugin = WebitelUiLean;
export const options: WebitelUiLeanInstallOptions = {
	directives: {
		tooltip: Tooltip,
	},
	icons,
	locale: en,
};
