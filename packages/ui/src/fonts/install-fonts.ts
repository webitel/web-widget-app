import { buildFontFaceCss, FONTS_DEV_PATH } from './font-faces';

// [Claude] Folder next to the site script (build/vite-plugins/widget-fonts.ts). Kept in a variable: Vite rewrites `new URL('literal', import.meta.url)` into a bundled asset, which would put the fonts back into the bundle.
const SCRIPT_FONTS_DIR = 'fonts/';

const STYLE_ATTRIBUTE = 'data-webitel-web-widget-fonts';

let loadFonts = true;

/** Turns the widget's own fonts off (`init({ loadFonts: false })`): nothing is declared or downloaded, and text uses the browser's default sans-serif. */
export const setLoadFonts = (enabled: boolean): void => {
	loadFonts = enabled;
};

/**
 * Where the widget loads its fonts from, or `null` when the site provides them.
 * - Site script: the `fonts/` folder next to the script, wherever it is hosted (Webitel cloud, on-prem), so no other host is involved.
 * - npm package: `null`. The site imports `@webitel/web-widget-ui/fonts.css` and its bundler serves the files from the site's own domain.
 */
export const getFontsBaseUrl = (): string | null => {
	if (import.meta.env.DEV) {
		return `${FONTS_DEV_PATH}/`;
	}
	if (__WIDGET_SCRIPT_BUILD__) {
		return new URL(SCRIPT_FONTS_DIR, import.meta.url).href;
	}
	return null;
};

// [Claude] @font-face declared inside a shadow root is not reliably loaded, so the fonts are declared on the page. Nothing is downloaded until text in these families is rendered; if a file can't be fetched, that text stays in the fallback system font.
export const installFonts = (
	baseUrl: string | null = getFontsBaseUrl(),
): void => {
	if (
		!loadFonts ||
		!baseUrl ||
		document.head.querySelector(`style[${STYLE_ATTRIBUTE}]`)
	) {
		return;
	}
	const style = document.createElement('style');
	style.setAttribute(STYLE_ATTRIBUTE, '');
	style.textContent = buildFontFaceCss(baseUrl);
	document.head.append(style);
};
