// [Claude] ui-sdk's global CSS (styleguide variables, typography, Tailwind, component styles) adapted for a shadow root instead of being loaded into the host page. Its embedded fonts are removed at build time (build/vite-plugins/strip-ui-sdk-fonts.ts); the widget declares its own (src/app/assets/fonts).
import uiSdkCss from '@webitel/ui-sdk/dist/ui-sdk.css?inline';
import { MONTSERRAT_FAMILY } from '../app/assets/fonts/font-faces';
import { rootToHost } from './root-to-host';
import { upsertSheet } from './shadow-use-style';

let isInstalled = false;

// [Claude] ui-sdk names Montserrat directly; the widget's copy has its own family name (see src/app/assets/fonts/font-faces.ts), followed by sans-serif, so text never falls back to ui-sdk's own fallbacks such as monospace when the font can't load.
const toShadowCss = (css: string): string =>
	rootToHost(css).replaceAll(
		/(["']?)\bMontserrat\b\1/g,
		`"${MONTSERRAT_FAMILY}",sans-serif`,
	);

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
