// [Claude] The only ui-sdk icons the widget renders, registered through ui-sdk's lean install (plugins/ui-sdk-lean), so only these reach the bundle. An icon missing here shows as its name in plain text; add it below under the name `wt-icon` gets.
import type { IconName } from '@webitel/ui-sdk/enums';
import chatFilled from '@webitel/ui-sdk/icons/sprite/chat--filled.svg?raw';
import close from '@webitel/ui-sdk/icons/sprite/close.svg?raw';

export default {
	'chat--filled': chatFilled,
	close,
} satisfies Partial<Record<IconName, string>>;
