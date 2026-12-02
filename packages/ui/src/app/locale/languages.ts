// [Claude] The languages Webitel's UI supports (same set as @webitel/ui-sdk and @webitel/ui-chats). Webitel writes Kazakh as `kz`; PrimeVue uses the ISO code `kk`.
export const LANGUAGES = [
	'en',
	'uk',
	'ru',
	'es',
	'kz',
	'pl',
	'ro',
	'uz',
	'vi',
] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'en';

/**
 * The widget's language as given: the site's explicit choice, then the page's
 * `<html lang>`, then the browser's language, then English. Passed to vue-i18n
 * as it is: vue-i18n drops the region itself (`uk-UA` finds the `uk` texts) and
 * falls back to English for a language the widget has no texts for.
 */
export const resolveLanguage = (preferred?: string | null): string =>
	preferred ||
	document.documentElement.lang ||
	navigator.language ||
	DEFAULT_LANGUAGE;

/** The widget's language for a tag, for what needs an exact code (PrimeVue's texts): its base (`uk-UA` → `uk`), or English when the widget doesn't have it. */
export const toLanguage = (tag: string): Language => {
	const [base = ''] = tag.split('-');
	return (LANGUAGES as readonly string[]).includes(base)
		? (base as Language)
		: DEFAULT_LANGUAGE;
};
