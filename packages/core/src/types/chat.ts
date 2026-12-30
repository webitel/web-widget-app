import type {
	ThreadMemberModel,
	ThreadMemberReadState,
} from '@webitel/chat-web-sdk';
import type { WidgetMessage } from './message';

export interface ChatState {
	messages: readonly WidgetMessage[];
	threadId: string | undefined;
	// everyone seen in the thread, also those who left
	members: readonly ThreadMemberModel[];
	// the guest's or customer's own member id
	selfMemberId: string | undefined;
	// by member id
	readStates: Readonly<Record<string, ThreadMemberReadState>>;
	readUpToSeq: number;
	hasOlder: boolean;
	loading: boolean;
}
