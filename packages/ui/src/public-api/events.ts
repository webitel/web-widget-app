import type { Message, WebWidgetClient } from '@webitel/web-widget-core';
import { type Ref, useHost, watch } from 'vue';

/** Names of the DOM events `<webitel-chat>` dispatches. */
export const WebitelChatEvent = {
	/** The chat window was shown. */
	OPEN: 'open',
	/** The chat window was hidden. */
	CLOSE: 'close',
	/** The unread count changed, e.g. for a counter on the site's own button. */
	UNREAD: 'unread',
	/** A new message arrived or was sent. */
	MESSAGE: 'message',
} as const;

export type WebitelChatEvent =
	(typeof WebitelChatEvent)[keyof typeof WebitelChatEvent];

/** `detail` of each DOM event `<webitel-chat>` dispatches. */
export type WebitelChatEventMap = {
	[WebitelChatEvent.OPEN]: undefined;
	[WebitelChatEvent.CLOSE]: undefined;
	[WebitelChatEvent.UNREAD]: {
		count: number;
	};
	[WebitelChatEvent.MESSAGE]: {
		message: Message;
	};
};

// [Claude] Standard DOM events from the host element, so any framework on the site can listen. `composed` lets them cross the shadow boundary, `bubbles` lets a listener sit on a parent.
export const useHostEvents = ({
	client,
	isOpen,
	unreadCount,
}: {
	client: Readonly<Ref<WebWidgetClient | null>>;
	isOpen: Readonly<Ref<boolean>>;
	unreadCount: Readonly<Ref<number>>;
}): void => {
	const host = useHost();

	const dispatch = <K extends keyof WebitelChatEventMap>(
		name: K,
		detail: WebitelChatEventMap[K],
	): void => {
		host?.dispatchEvent(
			new CustomEvent(name, {
				detail,
				bubbles: true,
				composed: true,
			}),
		);
	};

	watch(isOpen, (open) => {
		dispatch(open ? WebitelChatEvent.OPEN : WebitelChatEvent.CLOSE, undefined);
	});

	watch(unreadCount, (count) => {
		dispatch(WebitelChatEvent.UNREAD, {
			count,
		});
	});

	watch(
		client,
		(current, _previous, onCleanup) => {
			if (!current) {
				return;
			}
			const stop = current.on('message', (message) => {
				dispatch(WebitelChatEvent.MESSAGE, {
					message,
				});
			});
			onCleanup(stop);
		},
		{
			immediate: true,
		},
	);
};
