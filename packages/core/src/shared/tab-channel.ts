const RESET = 'reset';
const LOGIN = 'login';

export interface TabChannel {
	announceReset(): void;
	onReset(listener: () => void): () => void;
	announceLogin(): void;
	onLogin(listener: () => void): () => void;
	close(): void;
}

export function createTabChannel(name: string): TabChannel {
	if (typeof BroadcastChannel === 'undefined') {
		return {
			announceReset() {},
			onReset: () => () => {},
			announceLogin() {},
			onLogin: () => () => {},
			close() {},
		};
	}

	const channel = new BroadcastChannel(name);
	const on = (message: string, listener: () => void) => {
		const handle = (event: MessageEvent) => {
			if (event.data === message) listener();
		};
		channel.addEventListener('message', handle);
		return () => channel.removeEventListener('message', handle);
	};
	return {
		announceReset: () => channel.postMessage(RESET),
		onReset: (listener) => on(RESET, listener),
		announceLogin: () => channel.postMessage(LOGIN),
		onLogin: (listener) => on(LOGIN, listener),
		close: () => channel.close(),
	};
}
