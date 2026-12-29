import {
	type ChatState,
	type ConnectionState,
	countUnread,
	type WebWidgetClient,
	type WidgetMessage,
} from '@webitel/web-widget-core';
import {
	type ComputedRef,
	computed,
	type InjectionKey,
	inject,
	provide,
	type Ref,
	shallowRef,
	watch,
} from 'vue';

// [Claude] Core's client state as Vue refs, shared by every component of the widget. Core owns connecting, reconnecting and reset; this only mirrors what it reports. `reset()` needs no handling here: core clears its store and notifies subscribers like any other change.
export type WidgetClientState = {
	client: Readonly<Ref<WebWidgetClient | null>>;
	connectionState: Readonly<Ref<ConnectionState>>;
	chat: Readonly<Ref<ChatState>>;
	unreadCount: ComputedRef<number>;
	/** Calls `handler` for each new message of whichever client is set; returns a function that stops it. */
	onMessage(handler: (message: WidgetMessage) => void): () => void;
};

const EMPTY_CHAT: ChatState = {
	messages: [],
	threadId: undefined,
	readUpToSeq: 0,
	hasOlder: false,
	loading: false,
};

const WIDGET_CLIENT_KEY: InjectionKey<WidgetClientState> = Symbol(
	'webitel-web-widget-client',
);

// [Claude] The only place the widget reacts to its `client` prop: the site may set, replace or clear it at any time, and every subscription to the old client ends here before the new one is followed. Components read the client through this state instead of subscribing to it themselves. Subscriptions also end with the calling scope, i.e. when the element leaves the page.
export const createWidgetClientState = (
	client: Readonly<Ref<WebWidgetClient | null>>,
): WidgetClientState => {
	// [Claude] shallowRef: core's snapshots are immutable and replaced on every change, so deep reactivity would only add proxies.
	const connectionState = shallowRef<ConnectionState>('idle');
	const chat = shallowRef<ChatState>(EMPTY_CHAT);
	const messageHandlers = new Set<(message: WidgetMessage) => void>();

	watch(
		client,
		(current, _previous, onCleanup) => {
			connectionState.value = current?.connectionState ?? 'idle';
			chat.value = current?.getSnapshot() ?? EMPTY_CHAT;
			if (!current) {
				return;
			}
			const stops = [
				current.subscribe(() => {
					chat.value = current.getSnapshot();
				}),
				current.on('connection', (state) => {
					connectionState.value = state;
				}),
				current.on('message', (message) => {
					for (const handler of messageHandlers) {
						handler(message);
					}
				}),
			];
			onCleanup(() => {
				for (const stop of stops) {
					stop();
				}
			});
		},
		{
			immediate: true,
		},
	);

	return {
		client,
		connectionState,
		chat,
		unreadCount: computed(() => countUnread(chat.value)),
		onMessage: (handler) => {
			messageHandlers.add(handler);
			return () => {
				messageHandlers.delete(handler);
			};
		},
	};
};

export const provideWidgetClient = (
	client: Readonly<Ref<WebWidgetClient | null>>,
): WidgetClientState => {
	const state = createWidgetClientState(client);
	provide(WIDGET_CLIENT_KEY, state);
	return state;
};

export const useWidgetClient = (): WidgetClientState => {
	const state = inject(WIDGET_CLIENT_KEY);
	if (!state) {
		throw new Error(
			'useWidgetClient() needs provideWidgetClient() in the root component',
		);
	}
	return state;
};
