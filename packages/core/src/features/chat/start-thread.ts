import {
	type ChatMessage,
	ChatsSocketMessage,
	type ISocketMessage,
	type ISocketThread,
	type IThread,
} from '@webitel/chat-web-sdk';
import type { FeatureContext } from '../types';

// The guest's first message starts the thread. The send does not return it:
// the thread's id comes with its first socket event.
export async function startThread(
	{ sdk, session, socket }: FeatureContext,
	message: ChatMessage,
): Promise<IThread> {
	const threadId = nextThreadId(socket.client);
	await sdk.messages.sendTextMessage({
		body: message.body,
		...(message.sendId && {
			sendId: message.sendId,
		}),
		variables: session.variables,
	});
	return sdk.threads.fetchThread(await threadId);
}

function nextThreadId(
	client: FeatureContext['socket']['client'],
): Promise<string> {
	return new Promise((resolve) => {
		const done = (threadId: string) => {
			for (const off of offs) off();
			resolve(threadId);
		};
		const offs = [
			client.onMessage(ChatsSocketMessage.ThreadCreated, (payload) =>
				done((payload as ISocketThread).id),
			),
			client.onMessage(ChatsSocketMessage.ThreadMessage, (payload) =>
				done((payload as ISocketMessage).threadId),
			),
		];
	});
}
