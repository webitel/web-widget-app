import type {
	ThreadMemberModel,
	ThreadMemberReadState,
} from '@webitel/chat-web-sdk';
import type { WidgetMessage } from './message';

export interface ChatState {
	messages: readonly WidgetMessage[];
	threadId: string | undefined;
	// who is in the thread, and those who left since it was loaded
	members: readonly ThreadMemberModel[];
	// the guest's or customer's own member id
	selfMemberId: string | undefined;
	// by member id
	readStates: Readonly<Record<string, ThreadMemberReadState>>;
	readUpToSeq: number;
	hasOlder: boolean;
	loading: boolean;
}
