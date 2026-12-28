import type { PrimeVueConfiguration } from 'primevue/config';
import { createI18n } from 'vue-i18n';
import { DEFAULT_LANGUAGE, type Language, toLanguage } from './languages';
import en, { type WidgetMessages } from './messages/en';
import es from './messages/es';
import kz from './messages/kz';
import pl from './messages/pl';
import ro from './messages/ro';
import ru from './messages/ru';
import uk from './messages/uk';
import uz from './messages/uz';
import vi from './messages/vi';

export { type Language, resolveLanguage } from './languages';

// [Claude] One file per language, all bundled: a few short strings each. Every language has every text (the type checks it); English is still the fallback for a language the widget doesn't have.
const MESSAGES = {
	en,
	uk,
	ru,
	es,
	kz,
	pl,
	ro,
	uz,
	vi,
} satisfies Record<Language, WidgetMessages>;

// [Claude] Same mode as @webitel/ui-sdk's own i18n (Composition API, English fallback), so ui-sdk and ui-chats components can use this instance; the widget's texts sit under `widget.*` to keep clear of theirs.
export const createWidgetI18n = () =>
	createI18n({
		legacy: false,
		locale: DEFAULT_LANGUAGE,
		fallbackLocale: DEFAULT_LANGUAGE,
		messages: MESSAGES,
	});

type PrimevueLocale = NonNullable<PrimeVueConfiguration['locale']>;

// [Claude] PrimeVue's own texts (day and month names, "Clear", …) per language, each a separate chunk loaded only when that language is used. PrimeVue names Kazakh `kk`.
const PRIMEVUE_LOCALES: Record<Language, () => Promise<PrimevueLocale>> = {
	en: () => import('primelocale/js/en.js').then((module) => module.en),
	uk: () => import('primelocale/js/uk.js').then((module) => module.uk),
	ru: () => import('primelocale/js/ru.js').then((module) => module.ru),
	es: () => import('primelocale/js/es.js').then((module) => module.es),
	kz: () => import('primelocale/js/kk.js').then((module) => module.kk),
	pl: () => import('primelocale/js/pl.js').then((module) => module.pl),
	ro: () => import('primelocale/js/ro.js').then((module) => module.ro),
	uz: () => import('primelocale/js/uz.js').then((module) => module.uz),
	vi: () => import('primelocale/js/vi.js').then((module) => module.vi),
};

export const loadPrimevueLocale = (language: string): Promise<PrimevueLocale> =>
	PRIMEVUE_LOCALES[toLanguage(language)]();
