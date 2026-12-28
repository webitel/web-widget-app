import {
	type ChatMessage,
	ChatsSocketMessage,
	type ISocketMessage,
	type ISocketThread,
	type IThread,
} from '@webitel/chat-web-sdk';
import { WidgetError } from '../../shared/errors';
import { withTimeout } from '../../shared/timeout';
import { WidgetErrorCode } from '../../shared/types';
import type { FeatureContext } from '../types';

// how long the first message waits for its thread to show up on the socket
const THREAD_WAIT = 30_000;

// The guest's first message starts the thread. The send does not return it:
// the thread's id comes with its first socket event.
export async function startThread(
	{ sdk, session, socket }: FeatureContext,
	message: ChatMessage,
): Promise<IThread> {
	const next = nextThreadId(socket.client);
	const missed = new WidgetError(
		WidgetErrorCode.Network,
		'The thread of the first message did not come',
	);
	try {
		await sdk.messages.sendTextMessage({
			body: message.body,
			...(message.sendId && {
				sendId: message.sendId,
			}),
			variables: session.variables,
		});
		const threadId = await withTimeout(
			next.threadId,
			THREAD_WAIT,
			() => missed,
		).catch(() => undefined);
		if (threadId) return await sdk.threads.fetchThread(threadId);

		// the send went through, so the thread is there even when the socket
		// missed its event (a reconnect at that moment)
		const { items } = await sdk.threads.fetchThreads({
			size: 1,
		});
		if (items[0]) return items[0];
		throw missed;
	} finally {
		next.stop();
	}
}

// The id of the next thread the socket shows: its creation or its first message.
function nextThreadId(client: FeatureContext['socket']['client']) {
	const offs: Array<() => void> = [];
	const threadId = new Promise<string>((resolve) => {
		offs.push(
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
			for (const off of offs) off();
		},
	};
}
