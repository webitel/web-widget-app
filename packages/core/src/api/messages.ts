import { WidgetError } from '../shared/errors';
import { WidgetErrorCode } from '../shared/types';
import { decodeMessages, decodeRevision } from '../wire/message';
import {
	field,
	readList,
	readNumber,
	readString,
	readTime,
} from '../wire/read';
import type { ApiOptions, MessageEndpoints, SendRequest } from './types';

export function createMessagesApi({
	sdk,
	session,
}: ApiOptions): MessageEndpoints {
	const send = async ({
		content,
		sendId,
		threadId,
		replyToId,
		variables,
	}: SendRequest): Promise<unknown> => {
		const common = {
			sendId,
			...(threadId && {
				to: {
					threadId,
				},
			}),
			...(replyToId && {
				replyToMessageId: replyToId,
			}),
		};
		switch (content.type) {
			case 'text':
				return sdk.messages.sendTextMessage({
					...common,
					body: content.text,
					...(!threadId && {
						variables,
					}),
				});
			case 'location':
				return sdk.messages.sendLocationMessage({
					...common,
					to: requireThread(threadId),
					...withoutUndefined(content.location),
				});
			case 'contact':
				return sdk.messages.sendContactMessage({
					...common,
					to: requireThread(threadId),
					...withoutUndefined({
						name: content.contact.name,
						phoneNumber: content.contact.phone,
						email: content.contact.email,
					}),
				});
		}
	};

	return {
		async page(threadId, size, before) {
			const response = await sdk.messages.fetchMessageHistory(threadId, {
				size,
				...(before && {
					cursorId: before,
				}),
			});
			return {
				messages: decodeMessages(response.items, session.self),
				olderCursor: readString(field(response, 'next_cursor'), 'id'),
				updatesCursor: response.updatesCursor,
			};
		},
		async send(request) {
			const response = await send(request);
			return {
				id: readString(response, 'id'),
				threadId: readString(field(response, 'to'), 'thread_id'),
			};
		},
		async edit(id, text) {
			const response = await sdk.messages.editMessage(id, {
				body: text,
			});
			return {
				version: readNumber(response, 'version') ?? 0,
				editedAt: readTime(response, 'edited_at'),
			};
		},
		async delete(id) {
			const response = await sdk.messages.deleteMessages([
				id,
			]);
			const alreadyDeleted = readList(response, 'skipped').some(
				(item) => readString(item, 'reason') === 'REASON_ALREADY_DELETED',
			);
			if (!alreadyDeleted && !readList(response, 'deleted_ids').includes(id)) {
				throw new WidgetError(
					WidgetErrorCode.Unknown,
					'Message was not deleted',
					{
						details: readList(response, 'skipped'),
					},
				);
			}
			return readTime(response, 'deleted_at');
		},
		async revisions(id) {
			const revisions = await sdk.messages.fetchMessageRevisions(id);
			return revisions.map(decodeRevision);
		},
		async react(id, emoji) {
			await sdk.messages.setReaction(id, {
				emoji,
			});
		},
		async press(id, button) {
			await sdk.messages.sendInteractiveCallback(id, {
				buttonCode: button.code,
				...withoutUndefined({
					callbackData: button.data,
				}),
			});
		},
	};
}

type Defined<T> = {
	[K in keyof T]?: Exclude<T[K], undefined>;
};

function withoutUndefined<T extends object>(source: T): Defined<T> {
	return Object.fromEntries(
		Object.entries(source).filter(([, value]) => value !== undefined),
	) as Defined<T>;
}

// chat-web-sdk sends only a text message without a thread: the backend starts one from it.
function requireThread(threadId: string | undefined) {
	if (!threadId) {
		throw new WidgetError(
			WidgetErrorCode.BadRequest,
			'Start the chat with a text message',
		);
	}
	return {
		threadId,
	};
}
