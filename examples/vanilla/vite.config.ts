import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import widgetConfig from '../../packages/ui/vite.config.ts';

const fromRoot = (path: string) =>
	fileURLToPath(new URL(`../../${path}`, import.meta.url));

// [Claude] The page compiles the widget from source, so it takes the widget's own setup instead of a copy: the Vue plugin in custom-element mode, the Shadow DOM, font and icon swaps, the Vue/PrimeVue dedupe, its build flags and access to a linked ui-sdk. The widget's library build and tests stay in its own config.
export default defineConfig((env) => {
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
