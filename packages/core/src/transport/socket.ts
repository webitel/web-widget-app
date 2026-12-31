import {
	type ChatsSocketClientEventPayloadMap,
	type ChatsSocketConnection,
	ChatsSocketConnectionStatus,
	ChatsSocketMessage,
	createChatsSocketClient,
	createSocketConfig,
} from '@webitel/chat-web-sdk';
import { WidgetError } from '../shared/errors';
import { ConnectionState, WidgetErrorCode } from '../shared/types';
import type { Socket, SocketOptions } from './types';

const DisconnectStatus = {
	Unauthorized: 'UNAUTHORIZED',
	Evicted: 'EVICTED',
	IdentityLinked: 'IDENTITY_LINKED',
} as const;

type DisconnectedPayload =
	ChatsSocketClientEventPayloadMap[typeof ChatsSocketMessage.Disconnected];

// events the core, the timeline and typing follow; the rest go out as `unknown`
const handledEvents = new Set<string>([
	ChatsSocketMessage.Connected,
	ChatsSocketMessage.Disconnected,
	ChatsSocketMessage.Resync,
	ChatsSocketMessage.Ack,
	ChatsSocketMessage.ThreadMessage,
	ChatsSocketMessage.ThreadCreated,
	ChatsSocketMessage.MessageEdited,
	ChatsSocketMessage.MessageDeleted,
	ChatsSocketMessage.MessageStatus,
	ChatsSocketMessage.MessageReaction,
	ChatsSocketMessage.InteractiveCallback,
	ChatsSocketMessage.MemberAdded,
	ChatsSocketMessage.MemberLeft,
	ChatsSocketMessage.Typing,
]);

export function createSocket(options: SocketOptions): Socket {
	const url = options.url ?? defaultSocketUrl(options.baseUrl);

	const client = createChatsSocketClient({
		socketConfig: createSocketConfig({
			baseUrl: url,
			accessToken: () => options.token.getToken(),
			clientId: options.clientId,
		}),
		serviceConfig: options.serviceConfig,
		followBrowserNetwork: true,
	});

	let state: ConnectionState = ConnectionState.Idle;
	let active = false;
	// the server accepted this socket once: a drop after it is a reconnect
	let hasConnected = false;
	let authFailures = 0;
	let waiting: Promise<void> | undefined;
	let settleWaiting: ((error?: WidgetError) => void) | undefined;

	const setState = (next: ConnectionState) => {
		if (next === state) return;
		state = next;
		options.onStateChange(next);
	};

	const settle = (error?: WidgetError) => {
		settleWaiting?.(error);
	};

	const stop = (error: WidgetError) => {
		active = false;
		hasConnected = false;
		authFailures = 0;
		void client.disconnect();
		setState(ConnectionState.Disconnected);
		settle(error);
	};

	client.onConnectionChange((connection) => {
		if (active) setState(toConnectionState(connection, hasConnected));
	});

	client.onMessage(ChatsSocketMessage.Connected, () => {
		hasConnected = true;
		authFailures = 0;
		setState(ConnectionState.Connected);
		settle();
	});

	client.onMessage(ChatsSocketMessage.Disconnected, (payload) => {
		const { code, status } = payload as DisconnectedPayload;
		// also a 401, but the guest's token won't work again
		if (status === DisconnectStatus.IdentityLinked) {
			options.onIdentityLinked();
			return;
		}
		if (status === DisconnectStatus.Unauthorized || code === 401) {
			authFailures += 1;
			options.token.invalidate();
		}
		const error = disconnectError(status, authFailures);
		if (!error) return;
		// connect() rejects with it; with nobody waiting, the app is told
		const someoneWaits = settleWaiting !== undefined;
		stop(error);
		if (!someoneWaits) options.onError(error);
	});

	for (const name of Object.values(ChatsSocketMessage)) {
		if (handledEvents.has(name)) continue;
		client.onMessage(name, (payload) => options.onUnknown(name, payload));
	}

	const open = () => {
		active = true;
		// a failed first attempt is retried by the sdk; waiting settles on connected or stop
		client.connect().catch(() => {});
	};

	return {
		client,
		connect() {
			if (state === ConnectionState.Connected) return Promise.resolve();

			waiting ??= new Promise<void>((resolve, reject) => {
				settleWaiting = (error) => {
					waiting = undefined;
					settleWaiting = undefined;
					if (error) reject(error);
					else resolve();
				};
			});

			if (!active) open();
			return waiting;
		},
		disconnect() {
			stop(new WidgetError(WidgetErrorCode.Network, 'Socket disconnected'));
		},
		restart() {
			if (active) client.reconnect().catch(() => {});
		},
	};
}

// The sdk is "connected" once the socket opens, before the server accepts the
// token, and calls retries of a first connect "reconnecting" too.
function toConnectionState(
	{ status, authenticated }: ChatsSocketConnection,
	hasConnected: boolean,
): ConnectionState {
	if (authenticated) return ConnectionState.Connected;
	if (status === ChatsSocketConnectionStatus.Connected) {
		return ConnectionState.Authenticating;
	}
	return hasConnected
		? ConnectionState.Reconnecting
		: ConnectionState.Connecting;
}

// the IM socket is served at the host root, not under the REST path
function defaultSocketUrl(baseUrl: string): string {
	return `${new URL(baseUrl).origin.replace(/^http/, 'ws')}/im/ws`;
}

// a token that fails twice, or a newer connection, ends the socket; anything else is retried
function disconnectError(
	status: string | undefined,
	authFailures: number,
): WidgetError | undefined {
	if (authFailures > 1) {
		return new WidgetError(WidgetErrorCode.Auth, 'Socket authorization failed');
	}
	if (status === DisconnectStatus.Evicted) {
		return new WidgetError(
			WidgetErrorCode.Server,
			'Socket connection was evicted',
		);
	}
	return undefined;
}
