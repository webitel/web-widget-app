import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveLanguage, toLanguage } from './languages';

const setBrowserLanguage = (language: string) => {
	vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
};

describe('resolveLanguage', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		document.documentElement.lang = '';
	});

	it('takes the explicit language first', () => {
		document.documentElement.lang = 'pl';
		setBrowserLanguage('es');

		expect(resolveLanguage('uk')).toBe('uk');
	});

	it("falls back to the page's lang, then the browser's language", () => {
		setBrowserLanguage('ro-RO');
		expect(resolveLanguage()).toBe('ro-RO');

		document.documentElement.lang = 'vi';
		expect(resolveLanguage()).toBe('vi');
	});

	it('passes the tag on as it is, for vue-i18n to match', () => {
		expect(resolveLanguage('uk-UA')).toBe('uk-UA');
	});

	it('ends with English when nothing names a language', () => {
		setBrowserLanguage('');

		expect(resolveLanguage()).toBe('en');
	});
});

describe('toLanguage', () => {
	it("reads a tag's base, for PrimeVue's texts", () => {
		expect(toLanguage('uk-UA')).toBe('uk');
		expect(toLanguage('vi')).toBe('vi');
	});

	it("is English for a language the widget doesn't have", () => {
		expect(toLanguage('de-DE')).toBe('en');
	});
});
