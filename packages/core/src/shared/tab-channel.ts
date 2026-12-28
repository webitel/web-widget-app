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
	let closed = false;
	// a closed channel throws on postMessage; there is no tab to tell then
	const announce = (message: string) => {
		if (!closed) channel.postMessage(message);
	};
	const on = (message: string, listener: () => void) => {
		const handle = (event: MessageEvent) => {
			if (event.data === message) listener();
		};
		channel.addEventListener('message', handle);
		return () => channel.removeEventListener('message', handle);
	};

	return {
		announceReset: () => announce(RESET),
		onReset: (listener) => on(RESET, listener),
		announceLogin: () => announce(LOGIN),
		onLogin: (listener) => on(LOGIN, listener),
		close: () => {
			closed = true;
			channel.close();
		},
	};
}
