import { ChatsSocketMessage } from '@webitel/chat-web-sdk';
import { contactOf, readIdentity } from './identity';
import { decodeSocketMemberChange } from './member';
import { decodeMessage, decodeReactions } from './message';
import { readList, readNumber, readString, readTime } from './read';
import type { Identity, ServerEnvelope, ServerEvent } from './types';

// Socket events as chat-web-sdk hands them out: its event name and camelCased payload.
export function decodeServerEnvelope(
	name: string,
	payload: unknown,
	self: Identity | undefined,
): ServerEnvelope {
	return {
		updatesCursor:
			name === ChatsSocketMessage.Connected
				? undefined
				: readString(payload, 'updates_cursor'),
		event: decodeEvent(name, payload, self),
	};
}

function decodeEvent(
	name: string,
	body: unknown,
	self: Identity | undefined,
): ServerEvent {
	switch (name) {
		case ChatsSocketMessage.Connected:
			return {
				type: 'connected',
				updatesCursor: readString(body, 'updates_cursor'),
			};
		case ChatsSocketMessage.Disconnected:
			return {
				type: 'disconnected',
				code: readNumber(body, 'code'),
				status: readString(body, 'status'),
			};
		case ChatsSocketMessage.Resync:
			return {
				type: 'resync',
				cursor: readString(body, 'cursor'),
			};
		case ChatsSocketMessage.ThreadMessage: {
			const message = decodeMessage(body, self);
			if (!message) break;
			return {
				type: 'message',
				message,
			};
		}
		case ChatsSocketMessage.MessageEdited:
			return {
				type: 'message_edited',
				id: readString(body, 'id'),
				text: readString(body, 'body') ?? '',
				version: readNumber(body, 'version') ?? 0,
				editedAt: readTime(body, 'edited_at'),
			};
		case ChatsSocketMessage.MessageDeleted:
			return {
				type: 'message_deleted',
				id: readString(body, 'id'),
				deletedAt: readTime(body, 'deleted_at'),
			};
		case ChatsSocketMessage.MessageStatus:
			return {
				type: 'message_status',
				status: readString(body, 'status'),
				member: readIdentity(contactOf(body, 'member')),
				messageId: readString(body, 'message_id'),
				upToSeq: readNumber(body, 'up_to_seq'),
			};
		case ChatsSocketMessage.MessageReaction:
			return {
				type: 'reaction',
				messageId: readString(body, 'message_id'),
				reactions: decodeReactions(readList(body, 'reactions')),
			};
		case ChatsSocketMessage.MemberAdded:
			return {
				type: 'member',
				threadId: readString(body, 'thread_id'),
				change: decodeSocketMemberChange('joined', body),
			};
		case ChatsSocketMessage.MemberLeft:
			return {
				type: 'member',
				threadId: readString(body, 'thread_id'),
				change: decodeSocketMemberChange('left', body),
			};
		case ChatsSocketMessage.Typing:
			return {
				type: 'typing',
				from: readIdentity(contactOf(body, 'from')),
				name: readString(contactOf(body, 'from'), 'name'),
				timeoutMs: readNumber(body, 'timeout_ms') ?? 0,
			};
	}
	return {
		type: 'unknown',
		name,
		payload: body,
	};
}
