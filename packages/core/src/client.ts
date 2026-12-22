import { createAuthApi } from './api/auth';
import { createLinkGuest } from './api/link';
import { createTokenSource } from './auth';
import { createChatFeature } from './features/chat';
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

	const linkGuest = createLinkGuest({
		baseUrl: options.baseUrl,
		clientId: options.channelId,
		deviceId: () => getDeviceId(storage),
	});

	const session = createSession(
		async () => (await sdk.account.getAccount()).contact,
	);

	const socket = createSocket({
		baseUrl: options.baseUrl,
		url: options.socketUrl,
		clientId: options.channelId,
		token: tokens,
		serviceConfig: sdk.config,
		onIdentityLinked: () => tokens.guestLinked(),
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

	const reloadAsCustomer = async () => {
		chat.reset();
		store.setState(() => initialChatState);
		if (connectionState === 'idle' || connectionState === 'disconnected') {
			return;
		}
		socket.restart();
		await socket.connect();
		await chat.load();
	};
	tabs.onLogin(() => {
		reloadAsCustomer().catch(ctx.report);
	});

	return {
		get connectionState() {
			return connectionState;
		},
		messages: chat.messages,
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
		async login(token) {
			const result = await tokens.login(token, (guest) =>
				linkGuest(token, guest),
			);
			// an open socket stays authorized; the next connect takes the new token
			if (result === 'renewed') return;
			tabs.announceLogin();
			await reloadAsCustomer();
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
