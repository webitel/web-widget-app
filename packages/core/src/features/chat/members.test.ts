import type { IThread, IThreadMember } from '@webitel/chat-web-sdk';
import { describe, expect, it, vi } from 'vitest';
import { createMembers } from './members';

const thread = {
	id: 'thread-1',
} as IThread;
const ann = {
	id: 'ann',
} as IThreadMember;

function setup(fetchThread: () => Promise<unknown>) {
	const report = vi.fn();
	const fetch = vi.fn(fetchThread);
	const members = createMembers(
		{
			sdk: {
				threads: {
					fetchThread: fetch,
				},
			},
			report,
		} as unknown as Parameters<typeof createMembers>[0],
		() => {},
	);
	return {
		members,
		fetch,
		report,
	};
}

describe('members', () => {
	it('reports a failed lookup and looks up again on the next join', async () => {
		const { signal } = new AbortController();
		const failure = new Error('offline');
		const { members, fetch, report } = setup(async () => ({
			members: [
				ann,
			],
		}));
		fetch.mockRejectedValueOnce(failure);

		await members.joined(thread, 'ann', signal);
		expect(report).toHaveBeenCalledWith(failure);
		expect(members.known.has('ann')).toBe(false);

		await members.joined(thread, 'ann', signal);
		expect(members.known.get('ann')).toBe(ann);

		await members.joined(thread, 'ann', signal);
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('drops an answer that comes after a reset', async () => {
		const chat = new AbortController();
		const { members } = setup(async () => ({
			members: [
				ann,
			],
		}));

		const joining = members.joined(thread, 'ann', chat.signal);
		chat.abort();
		members.clear();
		await joining;

		expect(members.known.size).toBe(0);
	});
});
