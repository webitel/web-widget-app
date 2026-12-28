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
		const [newestThread] = items;
		if (!newestThread) {
			throw new WidgetError(
				WidgetErrorCode.Network,
				'The thread of the first message did not come',
			);
		}
		return newestThread;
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
	let resolve: (threadId: string | undefined) => void = () => {};
	const threadId = new Promise<string | undefined>((resolvePromise) => {
		resolve = resolvePromise;
	});

	const giveUp = () => resolve(undefined);
	const timer = setTimeout(giveUp, THREAD_WAIT);
	signal.addEventListener('abort', giveUp);
	const offCreated = client.onMessage(
		ChatsSocketMessage.ThreadCreated,
		(payload) => resolve((payload as ISocketThread).id),
	);
	const offMessage = client.onMessage(
		ChatsSocketMessage.ThreadMessage,
		(payload) => resolve((payload as ISocketMessage).threadId),
	);

	return {
		threadId,
		stop() {
			clearTimeout(timer);
			signal.removeEventListener('abort', giveUp);
			offCreated();
			offMessage();
		},
	};
}
