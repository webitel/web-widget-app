// [Claude] ui-sdk's global CSS (styleguide variables, typography, Tailwind, component styles) adapted for a shadow root instead of being loaded into the host page. Its embedded fonts are removed at build time (build/vite-plugins/strip-ui-sdk-fonts.ts); the widget declares its own (src/fonts).
import uiSdkCss from '@webitel/ui-sdk/dist/ui-sdk.css?inline';
import { MONTSERRAT_FAMILY } from '../fonts/font-faces';
import { upsertSheet } from './shadow-use-style';

let isInstalled = false;

// [Claude] `:root` never matches inside a shadow root; the host element plays that role there. `:root.theme--dark` has to become `:host(.theme--dark)`, because the host only matches through the functional form. ui-sdk names Montserrat directly; the widget's copy has its own family name (see src/fonts/font-faces.ts), followed by sans-serif, so text never falls back to ui-sdk's own fallbacks such as monospace when the font can't load.
const toShadowCss = (css: string): string =>
	css
		.replace(/:root(\.[\w-]+)/g, ':host($1)')
		.replace(/:root\b/g, ':host')
		.replace(/(["']?)\bMontserrat\b\1/g, `"${MONTSERRAT_FAMILY}",sans-serif`);

export const installUiSdkStyles = (): void => {
	if (isInstalled) {
		return;
	}
	isInstalled = true;
	// [Claude] Stops the site's inherited text styles (font, colour, letter-spacing, …) from flowing into the widget.
	upsertSheet(
		'webitel-host-reset',
		`:host{all:initial;display:block;font-family:"${MONTSERRAT_FAMILY}",sans-serif}`,
	);
	upsertSheet('webitel-ui-sdk-global', toShadowCss(uiSdkCss));
};
