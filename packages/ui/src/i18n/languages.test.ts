import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveLanguage } from './languages';

const setBrowserLanguages = (languages: string[]) => {
	vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages);
};

describe('resolveLanguage', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		document.documentElement.lang = '';
	});

	it('takes the explicit language first', () => {
		document.documentElement.lang = 'pl';
		setBrowserLanguages([
			'es',
		]);

		expect(resolveLanguage('uk')).toBe('uk');
	});

	it("falls back to the page's lang, then the browser's languages", () => {
		setBrowserLanguages([
			'de-DE',
			'ro-RO',
		]);
		expect(resolveLanguage()).toBe('ro');

		document.documentElement.lang = 'vi';
		expect(resolveLanguage()).toBe('vi');
	});

	it('ignores region and case, and reads Kazakh as kz', () => {
		expect(resolveLanguage('uk-UA')).toBe('uk');
		expect(resolveLanguage('RU_ru')).toBe('ru');
		expect(resolveLanguage('kk-KZ')).toBe('kz');
		expect(resolveLanguage('kz')).toBe('kz');
	});

	it('skips unsupported languages and ends with English', () => {
		document.documentElement.lang = 'fr';
		setBrowserLanguages([
			'de',
			'ja',
		]);

		expect(resolveLanguage('it')).toBe('en');
	});
});
