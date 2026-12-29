import { createAuthApi } from './api/auth';
import { createTokenSource } from './auth';
import { createChatFeature } from './features/chat';
import { createFilesFeature } from './features/files';
import type { FeatureContext } from './features/types';
import { createTypingFeature } from './features/typing';
import { createVariablesFeature } from './features/variables';
import { createSession } from './session';
import { getDeviceId } from './shared/device';
import { createEmitter } from './shared/emitter';
import { toWidgetError } from './shared/errors';
import { createStorage } from './shared/storage';
import { createTabChannel } from './shared/tab-channel';
import { createTabLock } from './shared/tab-lock';
import { initialChatState } from './store/chat';
import { createStore } from './store/create-store';
import { createHttpClient } from './transport/http';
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

	const http = createHttpClient({
		baseUrl: options.baseUrl,
		clientId: options.channelId,
		deviceId: () => getDeviceId(storage),
		token: {
			getToken: () => tokens.getToken(),
			invalidate: () => tokens.invalidate(),
		},
		...(options.captcha && {
			captcha: options.captcha,
		}),
	});

	const auth = createAuthApi({
		http,
		clientId: options.channelId,
	});

	const tokens = createTokenSource({
		auth: options.auth,
		storage,
		lock: createTabLock(`${tabScope}:token`),
		issue: (grant) => auth.token(grant),
		onRefresh: () => socket.restart(),
	});

	const sdk = createSdk({
		baseUrl: options.baseUrl,
		clientId: options.channelId,
		deviceId: () => getDeviceId(storage),
		token: tokens,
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
		report: (error) => emitter.emit('error', toWidgetError(error)),
		session,
		socket,
	};

	// the media endpoint is at the host root, like the socket, not under baseUrl
	const mediaUrl = `${new URL(options.baseUrl).origin}/im/media`;
	const files = createFilesFeature(http, mediaUrl);
	const chat = createChatFeature(ctx, files);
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
		messages: chat.messages,
		files,
		variables,
		reactions: {
			set: chat.react,
			clear: (messageId) => chat.react(messageId, ''),
		},
		typing,
		interactive: {
			press: chat.press,
		},
		async connect() {
			await socket.connect();
			await chat.load();
		},
		disconnect() {
			socket.disconnect();
			tokens.stop();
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
