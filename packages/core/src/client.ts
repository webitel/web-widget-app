import { createAuthApi } from './api/auth';
import { createTokenSource } from './auth';
import { createChatFeature } from './features/chat';
import type { FeatureContext } from './features/types';
import { createTypingFeature } from './features/typing';
import { createVariablesFeature } from './features/variables';
import { createSession } from './session';
import { getDeviceId } from './shared/device';
import { createEmitter } from './shared/emitter';
import { toRequestError, toWidgetError } from './shared/errors';
import { createStorage } from './shared/storage';
import { createTabChannel } from './shared/tab-channel';
import { createTabLock } from './shared/tab-lock';
import { initialChatState } from './store/chat';
import { createStore } from './store/create-store';
import { createSdk } from './transport/sdk';
import { createSocket } from './transport/socket';
import type {
	ClientEvents,
	ClientOptions,
	ConnectionState,
	WebWidgetClient,
} from './types/client';

export function createClient(options: ClientOptions): WebWidgetClient {
	const emitter = createEmitter<ClientEvents>();
	const tabScope = `webitel-widget:${options.channelId}`;
	const storage =
		options.storage ??
		createStorage({
			prefix: `${tabScope}:`,
		});
	const store = createStore(initialChatState);
	const tabs = createTabChannel(tabScope);
	let connectionState: ConnectionState = 'idle';

	const setConnectionState = (next: ConnectionState) => {
		if (next === connectionState) return;
		connectionState = next;
		emitter.emit('connection', next);
	};

	const tokens = createTokenSource({
		auth: options.auth,
		storage,
		lock: createTabLock(`${tabScope}:token`),
		issue: (grant) => auth.token(grant),
		onRefresh: () => socket.restart(),
	});

	const sdk = createSdk({
		baseUrl: options.baseUrl,
		// the IM gateway's media endpoint at the host root takes the guest's token
		mediaUrl: options.mediaUrl ?? '/im/media',
		clientId: options.channelId,
		deviceId: () => getDeviceId(storage),
		token: tokens,
	});

	const auth = createAuthApi({
		account: sdk.account,
		clientId: options.channelId,
		deviceId: () => getDeviceId(storage),
		captcha: options.captcha,
	});

	const session = createSession(
		async () => (await sdk.account.getAccount()).contact,
	);

	const socket = createSocket({
		baseUrl: options.baseUrl,
		url: options.socketUrl,
		token: tokens,
		serviceConfig: sdk.config,
		onUnknown: (name, payload) =>
			emitter.emit('unknown', {
				name,
				payload,
			}),
		onStateChange: setConnectionState,
		onError: (error) => emitter.emit('error', error),
	});

	const ctx: FeatureContext = {
		sdk,
		store,
		emitter,
		report: (error) =>
			emitter.emit('error', toWidgetError(toRequestError(error))),
		session,
		socket,
	};

	const chat = createChatFeature(ctx);
	const variables = createVariablesFeature(ctx);
	const typing = createTypingFeature(ctx);

	// Storage is shared with other tabs, so it is cleared once by the tab that resets.
	const resetLocal = () => {
		socket.disconnect();
		tokens.reset();
		chat.reset();
		session.reset();
		store.setState(() => initialChatState);
		setConnectionState('idle');
		emitter.emit('reset', undefined);
	};
	tabs.onReset(resetLocal);

	return {
		get connectionState() {
			return connectionState;
		},
		messages: withWidgetErrors(chat.messages),
		variables: withWidgetErrors(variables),
		reactions: withWidgetErrors({
			set: chat.react,
			clear: (messageId) => chat.react(messageId, ''),
		}),
		typing,
		interactive: withWidgetErrors({
			press: chat.press,
		}),
		async connect() {
			await socket.connect();
			await chat.load().catch(rethrowRequest);
		},
		disconnect() {
			socket.disconnect();
			tokens.stop();
		},
		destroy() {
			socket.disconnect();
			tokens.stop();
			chat.reset();
			// typing follows the store's thread, so it stops too
			store.setState(() => initialChatState);
			tabs.close();
		},
		reset() {
			storage.clear();
			resetLocal();
			tabs.announceReset();
		},
		getSnapshot: store.getSnapshot,
		subscribe: store.subscribe,
		on: emitter.on,
	};
}

const rethrowRequest = (error: unknown): never => {
	throw toRequestError(error);
};

// The sdk rejects with its own request errors; the app gets WidgetErrors.
// This is the one place they turn into WidgetErrors for the public API:
// every method of `api` gets wrapped by `catchRequestErrors`.
function withWidgetErrors<T extends object>(api: T): T {
	const wrapped: Record<string, unknown> = {};
	for (const [name, value] of Object.entries(api)) {
		if (typeof value === 'function') {
			wrapped[name] = catchRequestErrors(value);
		} else {
			wrapped[name] = value;
		}
	}
	return wrapped as T;
}

// The same method, but a rejection becomes a WidgetError.
function catchRequestErrors(method: (...args: unknown[]) => unknown) {
	return (...args: unknown[]) => {
		const result = method(...args);
		if (result instanceof Promise) {
			return result.catch(rethrowRequest);
		}
		return result;
	};
}
