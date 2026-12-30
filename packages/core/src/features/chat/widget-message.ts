import {
	type ChatMessage,
	getMessageAuthor,
	getMessageDelivery,
	type ThreadMemberModel,
	type ThreadTimelineSelf,
	type ThreadTimelineState,
	toMemberChange,
} from '@webitel/chat-web-sdk';
import type { WidgetMessage } from '../../types/message';

export interface MessageView {
	readStates: ThreadTimelineState['readStates'];
	selfMemberId?: string;
	self?: ThreadTimelineSelf;
	members: readonly ThreadMemberModel[];
}

export function toWidgetMessage(
	view: MessageView,
	message: ChatMessage,
): WidgetMessage {
	return {
		...message,
		author: getMessageAuthor(view, message),
		delivery: getMessageDelivery(view, message),
		memberChange: toMemberChange(message, {
			members: view.members,
		}),
	};
}

// joins and leaves of bots and of the guest are not shown
export function isShown(
	view: MessageView,
	{ memberChange }: WidgetMessage,
): boolean {
	if (!memberChange) return true;
	const { id, contactId } = memberChange.member;
	const isSelf =
		(id !== undefined && id === view.selfMemberId) ||
		(contactId !== undefined && contactId === view.self?.id);
	const member = view.members.find((member) => member.id === id);
	const isBot = Boolean(member?.contact.isBot);
	return !isSelf && !isBot;
}

// the callback of a button: undefined for a link, a request or a missing button
export function findCallback(
	message: ChatMessage | undefined,
	id: string,
):
	| {
			data?: string;
	  }
	| undefined {
	const rows = [
		...(message?.interactive?.markup?.rows ?? []),
		...(message?.interactive?.listReply?.sections ?? []),
	];
	return rows
		.flatMap(({ buttons }) => buttons ?? [])
		.find((button) => button.id === id)?.callback;
}

export function pendingMessage(body: string): ChatMessage {
	const sendId = crypto.randomUUID();
	return {
		id: sendId,
		sendId,
		threadId: '',
		type: 'text',
		body,
		createdAt: Date.now(),
		status: 'sending',
	};
}
