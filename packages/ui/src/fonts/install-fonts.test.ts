import { afterEach, describe, expect, it } from 'vitest';
import {
	buildFontFaceCss,
	FONT_FACES,
	MONTSERRAT_FAMILY,
	WORK_SANS_FAMILY,
} from './font-faces';
import { installFonts, setLoadFonts } from './install-fonts';

const BASE_URL = 'https://widget.example/widget/1.0.0/fonts/';

describe('buildFontFaceCss', () => {
	it('declares every font file under the given base URL', () => {
		const css = buildFontFaceCss(BASE_URL);

		expect(css.match(/@font-face/g)).toHaveLength(FONT_FACES.length);
		for (const { file } of FONT_FACES) {
			expect(css).toContain(`url("${BASE_URL}${file}")`);
		}
	});

	it('keeps URLs relative for the fonts.css entry, so the site bundler copies the files', () => {
		expect(buildFontFaceCss('./fonts/')).toContain(
			'url("./fonts/montserrat-latin-wght-normal.woff2")',
		);
	});

	it('keeps character sets apart with unicode-range and swaps in when loaded', () => {
		const css = buildFontFaceCss(BASE_URL);

		expect(css).toContain(
			`font-family:"${MONTSERRAT_FAMILY}";src:url("${BASE_URL}montserrat-cyrillic-wght-normal.woff2") format("woff2");font-weight:100 900;font-style:normal;font-display:swap;unicode-range:U+0301,U+0400-045F`,
		);
		expect(css).toContain(
			`font-family:"${WORK_SANS_FAMILY}";src:url("${BASE_URL}work-sans-latin-300-italic.woff2") format("woff2");font-weight:300;font-style:italic`,
		);
	});
});

describe('installFonts', () => {
	afterEach(() => {
		document.head.replaceChildren();
	});

	it('declares the fonts on the page once, however many widgets set up', () => {
		installFonts(BASE_URL);
		installFonts(BASE_URL);

		const styles = document.head.querySelectorAll(
			'style[data-webitel-web-widget-fonts]',
		);
		expect(styles).toHaveLength(1);
		expect(styles[0]?.textContent).toContain(MONTSERRAT_FAMILY);
	});

	it('declares nothing when the site provides the fonts itself (npm package)', () => {
		installFonts(null);

		expect(
			document.head.querySelector('style[data-webitel-web-widget-fonts]'),
		).toBeNull();
	});

	it('loads no fonts when loadFonts is false', () => {
		setLoadFonts(false);
		installFonts(BASE_URL);
		setLoadFonts(true);

		expect(
			document.head.querySelector('style[data-webitel-web-widget-fonts]'),
		).toBeNull();
	});
});
