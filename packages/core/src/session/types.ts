import type { ThreadTimelineSelf } from '@webitel/chat-web-sdk';
import type { Variables } from '../types/client';

export interface Session {
	readonly self: ThreadTimelineSelf | undefined;
	readonly variables: Variables;
	identify(): Promise<void>;
	addVariables(variables: Variables): void;
	reset(): void;
}
