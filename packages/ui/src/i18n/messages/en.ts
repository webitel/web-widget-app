// [Claude] The widget's own texts. `{brand}` is filled in by the template, so the product name keeps its markup and word order follows the language.
const en = {
	widget: {
		launcher: {
			open: 'Open chat',
			close: 'Close chat',
		},
		window: {
			label: 'Chat',
			close: 'Close chat',
		},
		footer: {
			poweredBy: 'Powered by {brand}',
		},
	},
};

export type WidgetMessages = typeof en;

export default en;
