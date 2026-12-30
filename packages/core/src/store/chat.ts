import type { ChatState } from '../types/chat';

export const initialChatState: ChatState = {
	messages: [],
	threadId: undefined,
	members: [],
	selfMemberId: undefined,
	readStates: {},
	readUpToSeq: 0,
	hasOlder: false,
	loading: false,
};

export function countUnread(state: ChatState): number {
	return state.messages.filter(
		(message) =>
			message.author !== 'self' &&
			message.author !== 'system' &&
			message.seq !== undefined &&
			message.seq > state.readUpToSeq,
	).length;
}
