import type { WidgetMessage } from './message';

export interface ChatState {
	messages: readonly WidgetMessage[];
	threadId: string | undefined;
	readUpToSeq: number;
	hasOlder: boolean;
	loading: boolean;
}
