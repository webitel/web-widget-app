import { createThreadTyping } from '@webitel/chat-web-sdk';
import type { TypingApi } from '../../types/client';
import type { FeatureContext } from '../types';

export function createTypingFeature(ctx: FeatureContext): TypingApi {
	const { api, store, socket } = ctx;
	const threadId = () => store.getSnapshot().threadId;

	const typing = createThreadTyping({
		thread: {
			get id() {
				return threadId() ?? '';
			},
			async sendTyping(params = {}) {
				const id = threadId();
				if (id) await api.threads.typing(id, params);
			},
		},
		socket,
	});

	typing.subscribe(() => {
		ctx.emitter.emit(
			'typing',
			typing.getSnapshot().typing.map(({ member, previewText }) => ({
				name: member.contact?.name,
				previewText,
			})),
		);
	});

	ctx.events.on('message', ({ message }) => {
		if (message.author === 'client') typing.stopTyping();
	});

	return {
		notify: typing.notifyTyping,
	};
}
