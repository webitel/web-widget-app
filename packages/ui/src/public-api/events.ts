import type { Message, WebWidgetClient } from '@webitel/web-widget-core';
import { type Ref, useHost, watch } from 'vue';

/** Names of the DOM events `<webitel-widget>` dispatches. */
export const WebitelWidgetEvent = {
	/** The chat window was shown. */
	OPEN: 'open',
	/** The chat window was hidden. */
	CLOSE: 'close',
	/** The unread count changed, e.g. for a counter on the site's own button. */
	UNREAD: 'unread',
	/** A new message arrived or was sent. */
	MESSAGE: 'message',
} as const;

export type WebitelWidgetEvent =
	(typeof WebitelWidgetEvent)[keyof typeof WebitelWidgetEvent];

/** `detail` of each DOM event `<webitel-widget>` dispatches. */
export type WebitelWidgetEventMap = {
	[WebitelWidgetEvent.OPEN]: undefined;
	[WebitelWidgetEvent.CLOSE]: undefined;
	[WebitelWidgetEvent.UNREAD]: {
		count: number;
	};
	[WebitelWidgetEvent.MESSAGE]: {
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

	const dispatch = <K extends keyof WebitelWidgetEventMap>(
		name: K,
		detail: WebitelWidgetEventMap[K],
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
		dispatch(
			open ? WebitelWidgetEvent.OPEN : WebitelWidgetEvent.CLOSE,
			undefined,
		);
	});

	watch(unreadCount, (count) => {
		dispatch(WebitelWidgetEvent.UNREAD, {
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
				dispatch(WebitelWidgetEvent.MESSAGE, {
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
