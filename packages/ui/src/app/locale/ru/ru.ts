import type { WidgetMessages } from '../en/en';

// [Claude] BA provides the texts in English, Ukrainian and Russian (Confluence "dft. Widget SDK UI" → Локалізація); strings its table doesn't have yet are translated by the team.
const ru: WidgetMessages = {
	widget: {
		launcher: {
			open: 'Открыть чат',
			close: 'Закрыть чат',
		},
		window: {
			label: 'Чат',
			close: 'Закрыть чат',
		},
		footer: {
			poweredBy: 'На базе {brand}',
		},
	},
};

export default ru;
