import { createThreadTyping } from '@webitel/chat-web-sdk';
import type { TypingApi } from '../../types/client';
import type { FeatureContext } from '../types';

export function createTypingFeature(ctx: FeatureContext): TypingApi {
	const { sdk, store, socket } = ctx;
	const threadId = () => store.getSnapshot().threadId;

	const typing = createThreadTyping({
		thread: {
			get id() {
				return threadId() ?? '';
			},
			async sendTyping(params = {}) {
				const id = threadId();
				if (id) await sdk.messages.sendTyping(id, params);
			},
		},
		socket: socket.client,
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

	ctx.emitter.on('message', ({ author }) => {
		if (author === 'self') typing.stopTyping();
	});

	return {
		notify: typing.notifyTyping,
	};
}
