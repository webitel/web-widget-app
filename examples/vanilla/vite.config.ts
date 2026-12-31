import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import widgetConfig from '../../packages/ui/vite.config.ts';

const fromRoot = (path: string) =>
	fileURLToPath(new URL(`../../${path}`, import.meta.url));

const SCRIPT = 'packages/ui/dist/script/webitel-web-widget.js';

// [Claude] The page compiles the widget from source, so it takes the widget's own setup instead of a copy: the Vue plugin in custom-element mode, the Shadow DOM, font and icon swaps, the Vue/PrimeVue dedupe, its build flags and access to a linked ui-sdk. The widget's library build and tests stay in its own config.
// [Claude] `--mode dist` (`npm run dev:example:dist`): the same page on the built site script (packages/ui/dist/script), core included, the way QA and customers get the widget, so a problem only the build has shows up here too. Nothing is compiled from source in this mode.
const distConfig = () => ({
	resolve: {
		alias: {
			'@webitel/web-widget-core': fromRoot(SCRIPT),
			'@webitel/web-widget-ui': fromRoot(SCRIPT),
		},
	},
});

export default defineConfig((env) => {
	if (env.mode === 'dist') {
		return distConfig();
	}
	const { plugins, resolve, define, server } = widgetConfig(env);

	return mergeConfig(
		{
			plugins,
			resolve,
			define: {
				...define,
				// [Claude] The widget's library build forces production; the page keeps Vue's dev warnings while developing.
				'process.env.NODE_ENV': JSON.stringify(env.mode),
			},
			server,
		},
		{
			resolve: {
				alias: {
					'@webitel/web-widget-core': fromRoot('packages/core/src/index.ts'),
					'@webitel/web-widget-ui': fromRoot('packages/ui/src/index.ts'),
				},
			},
		},
	);
});
