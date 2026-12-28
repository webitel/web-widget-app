import { createThreadTyping, type IThreadTyping } from '@webitel/chat-web-sdk';
import type { TypingApi } from '../../types/client';
import type { FeatureContext } from '../types';

// Typing of the thread the chat shows: none until the first message starts it.
export function createTypingFeature(ctx: FeatureContext): TypingApi {
	const { sdk, store, socket, emitter } = ctx;
	let threadId: string | undefined;
	let typing: IThreadTyping | undefined;

	const emit = () => {
		emitter.emit(
			'typing',
			(typing?.getSnapshot().typing ?? []).map(({ member, previewText }) => ({
				name: member.contact?.name,
				previewText,
			})),
		);
	};

	const follow = (id: string) => {
		const next = createThreadTyping({
			thread: {
				id,
				sendTyping: async (params = {}) => {
					await sdk.messages.sendTyping(id, params);
				},
			},
			socket: socket.client,
		});
		next.subscribe(emit);
		return next;
	};

	store.subscribe(() => {
		const next = store.getSnapshot().threadId;
		if (next === threadId) return;
		threadId = next;
		typing?.dispose();
		typing = next ? follow(next) : undefined;
		emit();
	});

	emitter.on('message', ({ author }) => {
		if (author === 'self') typing?.stopTyping();
	});

	return {
		notify: (previewText) => typing?.notifyTyping(previewText),
	};
}
