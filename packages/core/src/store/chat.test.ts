import { describe, expect, it } from 'vitest';
import type { WidgetMessage } from '../types/message';
import { countUnread, initialChatState } from './chat';

const message = (fields: Partial<WidgetMessage>) =>
	({
		author: 'member',
		seq: 1,
		...fields,
	}) as WidgetMessage;

describe('countUnread', () => {
	it("counts the other side's messages after the last read one", () => {
		const messages = [
			message({
				seq: 1,
			}),
			message({
				seq: 2,
			}),
			message({
				seq: 3,
				author: 'self',
			}),
		];

		expect(
			countUnread({
				...initialChatState,
				messages,
				readUpToSeq: 1,
			}),
		).toBe(1);
	});

	it('leaves out the messages merged from an earlier chat', () => {
		const messages = [
			message({
				seq: 9,
				originThreadId: 'earlier-thread',
			}),
			message({
				seq: 2,
			}),
		];

		expect(
			countUnread({
				...initialChatState,
				messages,
				readUpToSeq: 1,
			}),
		).toBe(1);
	});
});
