import {
	ChatsSocketConnectionStatus,
	ChatsSocketMessage,
	createChatsSocketClient,
	createSocketConfig,
} from '@webitel/chat-web-sdk';
import { WidgetError } from '../shared/errors';
import { WidgetErrorCode } from '../shared/types';
import type { ConnectionState } from '../types/client';
import type { Socket, SocketOptions } from './types';

const DisconnectStatus = {
	Unauthorized: 'UNAUTHORIZED',
	Evicted: 'EVICTED',
} as const;

export function createSocket(options: SocketOptions): Socket {
	const url =
		options.url ??
		`${options.baseUrl.replace(/\/+$/, '').replace(/^http/, 'ws')}/ws/im`;

	const client = createChatsSocketClient({
		socketConfig: createSocketConfig({
			baseUrl: url,
			accessToken: () => options.token.getToken(),
		}),
		serviceConfig: options.serviceConfig,
		followBrowserNetwork: true,
	});

	let state: ConnectionState = 'idle';
	let active = false;
	let hasConnected = false;
	let authFailures = 0;
	let waiting: Promise<void> | undefined;
	let settleWaiting: ((error?: WidgetError) => void) | undefined;

	const setState = (next: ConnectionState) => {
		if (next === state) return;
		state = next;
		options.onStateChange(next);
	};

	const settle = (error?: WidgetError): boolean => {
		if (!settleWaiting) return false;
		settleWaiting(error);
		return true;
	};

	const stop = (error: WidgetError): boolean => {
		active = false;
		hasConnected = false;
		authFailures = 0;
		void client.disconnect();
		setState('disconnected');
		return settle(error);
	};

	const retrying = () => {
		if (active) setState(hasConnected ? 'reconnecting' : 'connecting');
	};
	client.onState(ChatsSocketConnectionStatus.Connecting, retrying);
	client.onState(ChatsSocketConnectionStatus.Error, retrying);
	// the sdk reports "connected" once the socket opens, before the server accepts the token
	client.onState(ChatsSocketConnectionStatus.Connected, () => {
		if (active) setState('authenticating');
	});

	const receive = (name: string, payload: unknown) => {
		const envelope = options.decode(name, payload);
		const { event } = envelope;

		if (event.type === 'connected') {
			hasConnected = true;
			authFailures = 0;
			setState('connected');
			settle();
		}

		if (event.type === 'disconnected') {
			if (
				event.status === DisconnectStatus.Unauthorized ||
				event.code === 401
			) {
				authFailures += 1;
				options.token.invalidate();
			}
			const error =
				authFailures > 1
					? new WidgetError(WidgetErrorCode.Auth, 'Socket authorization failed')
					: event.status === DisconnectStatus.Evicted
						? new WidgetError(
								WidgetErrorCode.Server,
								'Socket connection was evicted',
							)
						: undefined;
			if (error && !stop(error)) options.onError(error);
		}

		options.onEnvelope(envelope);
	};

	for (const name of Object.values(ChatsSocketMessage)) {
		client.onMessage(name, (payload) => receive(name, payload));
	}

	const open = () => {
		active = true;
		// a failed first attempt is retried by the sdk; waiting settles on connected or stop
		client.connect().catch(() => {});
	};

	return {
		onMessage: (name, callback) => client.onMessage(name, callback),
		connect() {
			if (state === 'connected') return Promise.resolve();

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
			if (!active) return;
			void client.disconnect();
			open();
		},
	};
}
