import {
	type ChatMessage,
	ChatsSocketMessage,
	type ISocketMessage,
	type ISocketThread,
	type IThread,
} from '@webitel/chat-web-sdk';
import { WidgetError } from '../../shared/errors';
import { WidgetErrorCode } from '../../shared/types';
import type { FeatureContext } from '../types';

const THREAD_WAIT = 30_000;

// The guest's first message starts the thread. The send does not return it:
// the thread's id comes with its first socket event.
export async function startThread(
	{ sdk, session, socket }: FeatureContext,
	message: ChatMessage,
	signal: AbortSignal,
): Promise<IThread> {
	const next = nextThreadId(socket.client, signal);
	try {
		await sdk.messages.sendTextMessage({
			body: message.body,
			...(message.sendId && {
				sendId: message.sendId,
			}),
			variables: session.variables,
		});

		const threadId = await next.threadId;
		signal.throwIfAborted();
		if (threadId) return await sdk.threads.fetchThread(threadId);

		// the send went through, so the thread is there even when the socket
		// missed its event (a reconnect at that moment)
		const { items } = await sdk.threads.fetchThreads({
			size: 1,
		});
		if (items[0]) return items[0];

		throw new WidgetError(
			WidgetErrorCode.Network,
			'The thread of the first message did not come',
		);
	} finally {
		next.stop();
	}
}

// The id of the next thread the socket shows: its creation or its first
// message. Undefined when none shows up in THREAD_WAIT or the signal aborts.
function nextThreadId(
	client: FeatureContext['socket']['client'],
	signal: AbortSignal,
) {
	const offs: Array<() => void> = [];
	let timer: ReturnType<typeof setTimeout> | undefined;

	const threadId = new Promise<string | undefined>((resolve) => {
		const giveUp = () => resolve(undefined);
		timer = setTimeout(giveUp, THREAD_WAIT);
		signal.addEventListener('abort', giveUp);
		offs.push(
			() => signal.removeEventListener('abort', giveUp),
			client.onMessage(ChatsSocketMessage.ThreadCreated, (payload) =>
				resolve((payload as ISocketThread).id),
			),
			client.onMessage(ChatsSocketMessage.ThreadMessage, (payload) =>
				resolve((payload as ISocketMessage).threadId),
			),
		);
	});

	return {
		threadId,
		stop: () => {
			clearTimeout(timer);
			for (const off of offs) off();
		},
	};
}
