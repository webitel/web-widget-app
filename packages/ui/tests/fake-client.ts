// [Claude] A stand-in for core's client in tests: its store, its events and connect/disconnect, without any network. Outside src, so it never reaches the package.
import type {
	ChatState,
	ClientEvents,
	ConnectionState,
	WebWidgetClient,
	WidgetMessage,
} from '@webitel/web-widget-core';

export const EMPTY_CHAT: ChatState = {
	messages: [],
	threadId: undefined,
	readUpToSeq: 0,
	hasOlder: false,
	loading: false,
};

// [Claude] A message as core hands it out: chat-web-sdk's ChatMessage plus the answers core works out for the visitor.
export const createMessage = (
	seq: number,
	author: WidgetMessage['author'] = 'member',
): WidgetMessage => ({
	id: `message-${seq}`,
	threadId: 'thread',
	seq,
	type: 'text',
	body: `text ${seq}`,
	createdAt: seq,
	author,
	delivery: {
		mine: author === 'self',
		status: 'delivered',
		readBy: [],
		deliveredTo: [],
	},
	memberChange: undefined,
});

type Handler = (payload: unknown) => void;

export const createFakeClient = () => {
	let chat = EMPTY_CHAT;
	let connectionState: ConnectionState = 'idle';
	const listeners = new Set<() => void>();
	const handlers = new Map<keyof ClientEvents, Set<Handler>>();

	const client = {
		get connectionState() {
			return connectionState;
		},
		getSnapshot: () => chat,
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		on(event: keyof ClientEvents, handler: Handler) {
			const set = handlers.get(event) ?? new Set<Handler>();
			handlers.set(event, set);
			set.add(handler);
			return () => {
				set.delete(handler);
			};
		},
		connect: vi.fn(async () => {}),
		disconnect: vi.fn(),
	} as unknown as WebWidgetClient;

	return {
		client,
		setChat(next: ChatState) {
			chat = next;
			for (const listener of listeners) {
				listener();
			}
		},
		emit<K extends keyof ClientEvents>(event: K, payload: ClientEvents[K]) {
			if (event === 'connection') {
				connectionState = payload as ConnectionState;
			}
			for (const handler of handlers.get(event) ?? []) {
				handler(payload);
			}
		},
		subscriptionCount: () =>
			[
				...handlers.values(),
			].reduce((count, set) => count + set.size, listeners.size),
	};
};
