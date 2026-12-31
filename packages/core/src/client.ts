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
import { toRequestError, toWidgetError } from './shared/errors';
import { createStorage } from './shared/storage';
import { createTabChannel } from './shared/tab-channel';
import { createTabLock } from './shared/tab-lock';
import { ConnectionState } from './shared/types';
import { initialChatState } from './store/chat';
import { createStore } from './store/create-store';
import { createSdk } from './transport/sdk';
import { createSocket } from './transport/socket';
import type {
	ClientEvents,
	ClientOptions,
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
	let connectionState: ConnectionState = ConnectionState.Idle;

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
		setConnectionState(ConnectionState.Idle);
		emitter.emit('reset', undefined);
	};
	tabs.onReset(resetLocal);

	const switchToCustomer = async () => {
		chat.reset();
		store.setState(() => initialChatState);
		const isStopped =
			connectionState === ConnectionState.Idle ||
			connectionState === ConnectionState.Disconnected;
		// the next connect() takes the customer's token
		if (isStopped) return;
		socket.restart();
		await socket.connect();
		await chat.load();
	};
	tabs.onLogin(() => {
		switchToCustomer().catch(ctx.report);
	});

	return {
		get connectionState() {
			return connectionState;
		},
		messages: {
			send: withWidgetErrors(chat.messages.send),
			sendLocation: withWidgetErrors(chat.messages.sendLocation),
			sendContact: withWidgetErrors(chat.messages.sendContact),
			retry: withWidgetErrors(chat.messages.retry),
			edit: withWidgetErrors(chat.messages.edit),
			delete: withWidgetErrors(chat.messages.delete),
			revisions: withWidgetErrors(chat.messages.revisions),
			loadOlder: withWidgetErrors(chat.messages.loadOlder),
			markRead: chat.messages.markRead,
		},
		variables: {
			set: withWidgetErrors(variables.set),
			get: variables.get,
		},
		reactions: {
			set: withWidgetErrors(chat.react),
			clear: withWidgetErrors((messageId) => chat.react(messageId, '')),
		},
		typing,
		interactive: {
			press: withWidgetErrors(chat.press),
		},
		connect: withWidgetErrors(async () => {
			await socket.connect();
			await chat.load();
		}),
		disconnect() {
			socket.disconnect();
			tokens.stop();
		},
		login: withWidgetErrors(async (token) => {
			const isOtherCustomer = await tokens.login(token, (guest) =>
				linkGuest(token, guest),
			);
			if (isOtherCustomer) {
				tabs.announceLogin();
				await switchToCustomer();
			} else if (connectionState === ConnectionState.Connected) {
				// loads only a chat that failed to load before
				await chat.load();
			}
		}),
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

// The sdk rejects with its own request errors; the app gets WidgetErrors.
function withWidgetErrors<Args extends unknown[], Result>(
	method: (...args: Args) => Promise<Result>,
) {
	return async (...args: Args): Promise<Result> => {
		try {
			return await method(...args);
		} catch (error) {
			throw toRequestError(error);
		}
	};
}
