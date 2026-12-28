import type { Message } from '@webitel/web-widget-core';
import { onScopeDispose, type Ref, useHost, watch } from 'vue';
import type { WidgetClientState } from '../composables/widget-client';

/** Names of the DOM events `<webitel-web-widget>` dispatches. */
export const WebitelWebWidgetEvent = {
	/** The chat window was shown. */
	OPEN: 'open',
	/** The chat window was hidden. */
	CLOSE: 'close',
	/** The unread count changed, e.g. for a counter on the site's own button. */
	UNREAD: 'unread',
	/** A new message arrived or was sent. */
	MESSAGE: 'message',
} as const;

export type WebitelWebWidgetEvent =
	(typeof WebitelWebWidgetEvent)[keyof typeof WebitelWebWidgetEvent];

/** `detail` of each DOM event `<webitel-web-widget>` dispatches. */
export type WebitelWebWidgetEventMap = {
	[WebitelWebWidgetEvent.OPEN]: undefined;
	[WebitelWebWidgetEvent.CLOSE]: undefined;
	[WebitelWebWidgetEvent.UNREAD]: {
		count: number;
	};
	[WebitelWebWidgetEvent.MESSAGE]: {
		message: Message;
	};
};

// [Claude] Standard DOM events from the host element, so any framework on the site can listen. `composed` lets them cross the shadow boundary, `bubbles` lets a listener sit on a parent.
export const useHostEvents = ({
	clientState,
	isOpen,
}: {
	clientState: WidgetClientState;
	isOpen: Readonly<Ref<boolean>>;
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
		dispatch(
			open ? WebitelWebWidgetEvent.OPEN : WebitelWebWidgetEvent.CLOSE,
			undefined,
		);
	});

	watch(clientState.unreadCount, (count) => {
		dispatch(WebitelWebWidgetEvent.UNREAD, {
			count,
		});
	});

	// [Claude] Through the client state, which follows whichever client is set (composables/widget-client.ts), so a swapped client needs nothing here.
	onScopeDispose(
		clientState.onMessage((message) => {
			dispatch(WebitelWebWidgetEvent.MESSAGE, {
				message,
			});
		}),
	);
};
