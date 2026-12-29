// [Claude] The widget's web fonts, one entry per published file. build/vite-plugins/widget-fonts.ts copies the files from the @fontsource packages into the package: next to the site script, which declares them itself (install-fonts.ts), and under the `@webitel/web-widget-ui/fonts.css` entry, which sites using the npm package import. Split by character set with `unicode-range`, so the browser downloads only the sets the text on screen needs.

export type WidgetFontFace = {
	family: string;
	/** npm package the file is copied from */
	package: string;
	file: string;
	weight: string;
	style: 'normal' | 'italic';
	unicodeRange: string;
};

// [Claude] Own family names, so a site that loads its own Montserrat or Work Sans never mixes its faces with the widget's.
export const MONTSERRAT_FAMILY = 'Webitel Montserrat';
export const WORK_SANS_FAMILY = 'Webitel Work Sans';

// [Claude] Where the Vite dev server serves the files from node_modules (build/vite-plugins/widget-fonts.ts).
export const FONTS_DEV_PATH = '/@webitel-web-widget-fonts';

// [Claude] Copied from the @fontsource CSS, so the ranges match the files.
const UNICODE_RANGES = {
	latin:
		'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
	'latin-ext':
		'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
	cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
	'cyrillic-ext':
		'U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F',
	vietnamese:
		'U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB',
} as const;

type Subset = keyof typeof UNICODE_RANGES;

// [Claude] Montserrat: header, footer and the rest of the widget's own UI, and the Cyrillic fallback for message text. One variable file per character set covers every weight.
const MONTSERRAT_SUBSETS: Subset[] = [
	'latin',
	'latin-ext',
	'cyrillic',
	'cyrillic-ext',
	'vietnamese',
];

// [Claude] Work Sans: message text, times and system events, the only places the widget design uses it (Light 300 and Light 300 italic). It has no Cyrillic; Cyrillic falls back to Montserrat, as in agent-workspace-app (its ADR-0024).
const WORK_SANS_SUBSETS: Subset[] = [
	'latin',
	'latin-ext',
	'vietnamese',
];
const WORK_SANS_STYLES: WidgetFontFace['style'][] = [
	'normal',
	'italic',
];

export const FONT_FACES: WidgetFontFace[] = [
	...MONTSERRAT_SUBSETS.map((subset) => ({
		family: MONTSERRAT_FAMILY,
		package: '@fontsource-variable/montserrat',
		file: `montserrat-${subset}-wght-normal.woff2`,
		weight: '100 900',
		style: 'normal' as const,
		unicodeRange: UNICODE_RANGES[subset],
	})),
	...WORK_SANS_SUBSETS.flatMap((subset) =>
		WORK_SANS_STYLES.map((style) => ({
			family: WORK_SANS_FAMILY,
			package: '@fontsource/work-sans',
			file: `work-sans-${subset}-300-${style}.woff2`,
			weight: '300',
			style,
			unicodeRange: UNICODE_RANGES[subset],
		})),
	),
];

// [Claude] One @font-face per file, with URLs relative to `baseUrl`. Used both at runtime and at build time for fonts.css, so the two can't drift apart.
export const buildFontFaceCss = (baseUrl: string): string =>
	FONT_FACES.map(
		({ family, file, weight, style, unicodeRange }) =>
			`@font-face{font-family:"${family}";src:url("${baseUrl}${file}") format("woff2");font-weight:${weight};font-style:${style};font-display:swap;unicode-range:${unicodeRange}}`,
	).join('\n');
