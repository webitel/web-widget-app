// [Claude] The languages Webitel's UI supports (same set as @webitel/ui-sdk and @webitel/ui-chats). Webitel writes Kazakh as `kz`; browsers and PrimeVue use the ISO code `kk`.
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

const ISO_TO_WEBITEL: Record<string, Language> = {
	kk: 'kz',
};

const toLanguage = (tag: string | null | undefined): Language | undefined => {
	const base = tag?.trim().toLowerCase().split(/[-_]/)[0];
	if (!base) {
		return undefined;
	}
	const code = ISO_TO_WEBITEL[base] ?? base;
	return (LANGUAGES as readonly string[]).includes(code)
		? (code as Language)
		: undefined;
};

/**
 * The widget's language: the site's explicit choice, then the page's
 * `<html lang>`, then the visitor's browser languages, then English.
 * Region and script parts are ignored (`uk-UA` → `uk`), `kk` maps to `kz`.
 */
export const resolveLanguage = (preferred?: string | null): Language => {
	const candidates = [
		preferred,
		document.documentElement.lang,
		...(navigator.languages ?? [
			navigator.language,
		]),
	];
	for (const candidate of candidates) {
		const language = toLanguage(candidate);
		if (language) {
			return language;
		}
	}
	return DEFAULT_LANGUAGE;
};
