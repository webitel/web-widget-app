import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

// [Claude] ui-sdk's icon repository, whether ui-sdk comes from npm or is `npm link`ed (then the path is the ui-sdk repo itself).
const ICONS_REPOSITORY_PATTERN =
	/ui-sdk[\\/]src[\\/]assets[\\/]icons[\\/]iconsRepository\.ts$/;

/** How src/app/assets/icons/sprite/index.ts imports an SVG from ui-sdk's sprite folder: `ui-sdk-icons/close.svg?raw`. */
const ICON_PREFIX = 'ui-sdk-icons/';

const WIDGET_ICONS = fileURLToPath(
	new URL('../../src/app/assets/icons/sprite/index.ts', import.meta.url),
);

// [Claude] ui-sdk's icon repository fills itself with all 266 SVGs from its `./sprite` list as soon as `wt-icon` imports it. Here that list is swapped for the widget's own (src/app/assets/icons/sprite/index.ts), so only the icons the widget renders reach the bundle. Other apps keep the full set: this runs only in the widget's build.
export const widgetIcons = (): Plugin => {
	let spriteDir: string | undefined;
	let isBuild = false;

	return {
		name: 'webitel-widget:icons',
		enforce: 'pre',
		configResolved(config) {
			isBuild = config.command === 'build';
		},
		resolveId(source, importer) {
			if (
				source === './sprite' &&
				importer &&
				ICONS_REPOSITORY_PATTERN.test(importer)
			) {
				spriteDir = join(dirname(importer), 'sprite');
				return WIDGET_ICONS;
			}
			if (source.startsWith(ICON_PREFIX)) {
				if (!spriteDir) {
					this.error(
						`${source}: ui-sdk's icon folder is unknown. src/app/assets/icons/sprite/index.ts must only be reached through ui-sdk's icon repository.`,
					);
				}
				return join(spriteDir, source.slice(ICON_PREFIX.length));
			}
			return null;
		},
		// [Claude] If ui-sdk moves or renames its icon repository, the swap stops matching and all 266 icons would quietly return; this fails the build instead.
		buildEnd(error) {
			if (isBuild && !error && !spriteDir) {
				this.error(
					"ui-sdk's icon repository (src/assets/icons/iconsRepository.ts importing './sprite') was not found, so the widget would bundle every ui-sdk icon. Update ICONS_REPOSITORY_PATTERN in build/vite-plugins/widget-icons.ts.",
				);
			}
		},
	};
};
