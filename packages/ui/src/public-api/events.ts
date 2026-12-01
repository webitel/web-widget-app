import type { Message, WebWidgetClient } from '@webitel/web-widget-core';
import { type Ref, useHost, watch } from 'vue';

/** DOM events `<webitel-web-widget>` dispatches; `detail` of each. */
export type WebitelWebWidgetEventMap = {
	/** The chat window was shown. */
	open: undefined;
	/** The chat window was hidden. */
	close: undefined;
	/** The unread count changed, e.g. for a counter on the site's own button. */
	unread: {
		count: number;
	};
	/** A new message arrived or was sent. */
	message: {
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

	const dispatch = <K extends keyof WebitelWebWidgetEventMap>(
		name: K,
		detail: WebitelWebWidgetEventMap[K],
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
		dispatch(open ? 'open' : 'close', undefined);
	});

	watch(unreadCount, (count) => {
		dispatch('unread', {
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
				dispatch('message', {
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
