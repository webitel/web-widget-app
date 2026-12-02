// [Claude] The only ui-sdk icons the widget renders. build/vite-plugins/widget-icons.ts puts this list in place of ui-sdk's full one (266 icons), so `wt-icon` finds just these. An icon missing here shows as its name in plain text; add it below under the name `wt-icon` gets.
import chatFilled from 'ui-sdk-icons/chat--filled.svg?raw';
import close from 'ui-sdk-icons/close.svg?raw';

export default {
	'chat--filled': chatFilled,
	close,
} as Record<string, string>;
