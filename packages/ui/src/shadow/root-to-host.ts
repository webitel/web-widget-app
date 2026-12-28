// [Claude] `:root` never matches inside a shadow root; the host element plays that role there. `:root.theme--dark` has to become `:host(.theme--dark)`, because the host only matches through the functional form.
export const rootToHost = (css: string): string =>
	css
		.replaceAll(/:root(\.[\w-]+)/g, ':host($1)')
		.replaceAll(/:root\b/g, ':host');
