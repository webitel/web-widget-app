// [Claude] The widget's design tokens: Figma's "Widget" variables (mode Webitel), generated into CSS by @webitel/styleguide (token-generation/apps/web-widget). Adopted into the shadow root, where the components read them.
import widgetTokensCss from '@webitel/styleguide/web-widget?inline';
import { rootToHost } from './root-to-host';
import { upsertSheet } from './shadow-use-style';

let isInstalled = false;

export const installWidgetTokens = (): void => {
	if (isInstalled) {
		return;
	}
	isInstalled = true;
	upsertSheet('webitel-web-widget-tokens', rootToHost(widgetTokensCss));
};
