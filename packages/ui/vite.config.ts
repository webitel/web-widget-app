import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { searchForWorkspaceRoot } from 'vite';
import { defineConfig } from 'vitest/config';
import { shadowAliases } from './build/shadow-aliases.ts';
import { stripUiSdkFonts } from './build/vite-plugins/strip-ui-sdk-fonts.ts';
import { widgetFonts } from './build/vite-plugins/widget-fonts.ts';

// [Claude] Real folders of the @webitel packages the widget compiles from source. When they are `npm link`ed, they live outside this repo and Vite's dev server and Vitest would refuse to read them.
const webitelPackageDirs = [
	'@webitel/ui-sdk',
	'@webitel/styleguide',
]
	.map((name) =>
		fileURLToPath(new URL(`../../node_modules/${name}`, import.meta.url)),
	)
	.filter((path) => existsSync(path))
	.map((path) => realpathSync(path));

// [Claude] Two builds of the same sources. The default one is the npm package: core stays external, the site's bundler resolves it. `--mode script` is the single file for sites (dist/script/webitel-web-widget.js): core included, loaded with one <script type="module"> tag. It stays an ES module, not IIFE, so the chat window can still be split into a chunk that loads on first open.
export default defineConfig(({ mode }) => {
	const isScript = mode === 'script';

	return {
		plugins: [
			// [Claude] Every SFC, ours and ui-sdk's, compiles in custom-element mode: its <style> becomes a string that Vue adds into the widget's shadow root instead of a CSS file the page would load.
			vue({
				features: {
					customElement: true,
				},
			}),
			stripUiSdkFonts(),
			widgetFonts({
				target: isScript ? 'script' : 'npm',
			}),
		],
		resolve: {
			alias: shadowAliases,
			// [Claude] When @webitel/ui-sdk is `npm link`ed, its files resolve packages from the ui-sdk repo's own node_modules, which would bundle a second Vue and PrimeVue next to the widget's. These always come from the widget's copy; @primeuix/styled holds PrimeVue's theme state, so it must be shared too.
			dedupe: [
				'vue',
				'vue-i18n',
				'primevue',
				'@primevue/core',
				'@primeuix/styled',
				'@primeuix/utils',
			],
		},
		server: {
			fs: {
				allow: [
					searchForWorkspaceRoot(process.cwd()),
					...webitelPackageDirs,
				],
			},
		},
		// [Claude] Vue is bundled into both builds, and library mode leaves `process.env.NODE_ENV` as is, which would throw in the browser.
		define: {
			'process.env.NODE_ENV': JSON.stringify('production'),
			// [Claude] vue-i18n's build flags: the global `$t` and `<i18n-t>` that ui-sdk components use, Composition API only, no devtools in production.
			__VUE_I18N_FULL_INSTALL__: JSON.stringify(true),
			__VUE_I18N_LEGACY_API__: JSON.stringify(false),
			__INTLIFY_PROD_DEVTOOLS__: JSON.stringify(false),
			// [Claude] Only the site script loads its fonts itself, from the folder next to it (src/app/assets/fonts/install-fonts.ts).
			__WIDGET_SCRIPT_BUILD__: JSON.stringify(isScript),
		},
		build: {
			lib: {
				entry: isScript ? 'src/script.ts' : 'src/index.ts',
				formats: [
					'es',
				],
				fileName: isScript ? 'webitel-web-widget' : 'index',
			},
			outDir: isScript ? 'dist/script' : 'dist',
			sourcemap: true,
			// [Claude] Read by build/check-size.ts to tell what loads with the page from what loads later.
			manifest: isScript,
			rollupOptions: {
				external: isScript
					? []
					: [
							'@webitel/web-widget-core',
						],
			},
		},
		test: {
			name: 'ui',
			environment: 'happy-dom',
			// [Claude] describe, it, expect, vi, … without importing them in every test, as in @webitel/ui-sdk.
			globals: true,
			// [Claude] ui-sdk and the styleguide ship TypeScript and .vue sources, and PrimeVue is swapped through aliases (build/shadow-aliases.ts): all of them have to go through Vite instead of being loaded as plain node_modules.
			server: {
				deps: {
					inline: [
						/@webitel\/ui-sdk/,
						/@webitel\/styleguide/,
						/primevue/,
						/@primevue/,
						/@primeuix/,
					],
				},
			},
			alias: {
				'@webitel/web-widget-core': fileURLToPath(
					new URL('../core/src/index.ts', import.meta.url),
				),
			},
		},
	};
});
