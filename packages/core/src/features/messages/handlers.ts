import { withMessages, withThread } from '../../store/chat';
import {
	deleteMessage,
	editMessage,
	upsertMessage,
} from '../../store/messages';
import type { FeatureContext } from '../types';

export function subscribeMessageEvents(ctx: FeatureContext): void {
	const { store } = ctx;

	ctx.events.on('message', ({ message }) => {
		store.setState(withThread(message.threadId));
		store.setState(withMessages((list) => upsertMessage(list, message)));
		ctx.emitter.emit('message', message);
	});

	ctx.events.on('message_edited', ({ id, text, version, editedAt }) => {
		if (!id) return;
		store.setState(
			withMessages((list) =>
				editMessage(list, id, {
					text,
					version,
					editedAt,
				}),
			),
		);
	});

	ctx.events.on('message_deleted', ({ id, deletedAt }) => {
		if (!id) return;
		store.setState(withMessages((list) => deleteMessage(list, id, deletedAt)));
	});
}
