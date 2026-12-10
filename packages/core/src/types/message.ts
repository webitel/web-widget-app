import type {
	ChatMemberChange,
	ChatMessage,
	MessageAuthor,
	MessageDelivery,
} from '@webitel/chat-web-sdk';

export type WidgetMessage = ChatMessage & {
	author: MessageAuthor;
	delivery: MessageDelivery;
	memberChange: ChatMemberChange | undefined;
};
