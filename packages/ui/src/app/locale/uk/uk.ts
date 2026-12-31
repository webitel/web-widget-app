import type { WidgetMessages } from '../en/en';

// [Claude] BA provides the texts in English, Ukrainian and Russian (Confluence "dft. Widget SDK UI" → Локалізація); strings its table doesn't have yet are translated by the team.
const uk: WidgetMessages = {
	widget: {
		launcher: {
			open: 'Відкрити чат',
			close: 'Закрити чат',
		},
		window: {
			label: 'Чат',
			close: 'Закрити чат',
		},
		footer: {
			poweredBy: 'На базі {brand}',
		},
	},
};

export default uk;
