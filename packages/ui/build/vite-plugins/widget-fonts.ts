import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import {
	buildFontFaceCss,
	FONT_FACES,
	FONTS_DEV_PATH,
	type WidgetFontFace,
} from '../../src/app/assets/fonts/font-faces.ts';

const require = createRequire(import.meta.url);

// [Claude] @fontsource packages export only CSS entries, so the package folder is found through its index.css.
const packageDir = (name: string): string => dirname(require.resolve(name));

const sourcePath = (face: WidgetFontFace): string =>
	join(packageDir(face.package), 'files', face.file);

const FONT_PACKAGES = [
	...new Set(FONT_FACES.map((face) => face.package)),
];

/**
 * Where each build puts the font files, relative to its output folder.
 * - `npm` (dist/): `assets/fonts/` plus `assets/fonts.css`, the `@webitel/web-widget-ui/fonts.css` entry. Relative URLs, so the site's bundler copies the files into its own build.
 * - `script` (dist/script/): `fonts/` next to the script, which declares them itself (src/app/assets/fonts/install-fonts.ts). The folder is self-contained: hosting it anywhere means copying it as is.
 */
const FONTS_DIR = {
	npm: 'assets/fonts/',
	script: 'fonts/',
} as const;

// [Claude] Puts the widget's font files into the build output, together with their SIL Open Font License texts, which must travel with the files. The dev server serves the same files from node_modules.
export const widgetFonts = ({
	target,
}: {
	target: keyof typeof FONTS_DIR;
}): Plugin => ({
	name: 'webitel-web-widget:fonts',
	configureServer(server) {
		server.middlewares.use(FONTS_DEV_PATH, (request, response, next) => {
			const face = FONT_FACES.find(({ file }) => request.url === `/${file}`);
			if (!face) {
				next();
				return;
			}
			response.setHeader('Content-Type', 'font/woff2');
			response.end(readFileSync(sourcePath(face)));
		});
	},
	generateBundle() {
		const dir = FONTS_DIR[target];
		for (const face of FONT_FACES) {
			this.emitFile({
				type: 'asset',
				fileName: `${dir}${face.file}`,
				source: readFileSync(sourcePath(face)),
			});
		}
		for (const name of FONT_PACKAGES) {
			this.emitFile({
				type: 'asset',
				fileName: `${dir}LICENSE-${name.split('/').pop()}.txt`,
				source: readFileSync(join(packageDir(name), 'LICENSE')),
			});
		}
		if (target === 'npm') {
			this.emitFile({
				type: 'asset',
				fileName: 'assets/fonts.css',
				source: `${buildFontFaceCss('./fonts/')}\n`,
			});
		}
	},
});
