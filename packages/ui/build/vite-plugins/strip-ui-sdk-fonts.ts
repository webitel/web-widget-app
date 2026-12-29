import type { Plugin } from 'vite';

const FONT_FACE_PATTERN = /@font-face\s*\{[^}]*\}/g;

// [Claude] Matches ui-sdk's global stylesheet whether ui-sdk comes from npm or is `npm link`ed (then the path is the ui-sdk repo itself).
const UI_SDK_CSS_PATTERN = /[\\/]ui-sdk\.css(\?|$)/;

// [Claude] ui-sdk's global CSS embeds every Montserrat weight and style plus a password-masking font as base64 @font-face rules: 38 rules, ~3.7 MB gzip of the widget's 3.96 MB. Removed at build time, before Vite turns the file into a string, so they never reach the bundle. The widget declares its own font instead (src/shadow/ui-sdk-styles.ts).
export const stripUiSdkFonts = (): Plugin => ({
	name: 'webitel-web-widget:strip-ui-sdk-fonts',
	enforce: 'pre',
	transform(code, id) {
		if (!UI_SDK_CSS_PATTERN.test(id)) {
			return null;
		}
		return {
			code: code.replace(FONT_FACE_PATTERN, ''),
			map: null,
		};
	},
});
