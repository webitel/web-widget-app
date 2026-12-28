import type { IThread, IThreadMember } from '@webitel/chat-web-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMembers } from './members';

const thread = {
	id: 'thread-1',
} as IThread;
const ann = {
	id: 'ann',
} as IThreadMember;

function setup(fetchThread: () => Promise<unknown>) {
	const report = vi.fn();
	const sdk = {
		threads: {
			fetchThread: vi.fn(fetchThread),
		},
	};
	const members = createMembers(
		{
			sdk,
			report,
		} as unknown as Parameters<typeof createMembers>[0],
		() => {},
	);
	return {
		members,
		sdk,
		report,
	};
}

describe('members', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('looks a member up again later when the lookup failed', async () => {
		vi.useFakeTimers();
		let calls = 0;
		const { members, sdk, report } = setup(async () => {
			calls += 1;
			if (calls === 1) throw new Error('offline');
			return {
				members: [
					ann,
				],
			};
		});

		members.joined(thread, 'ann');
		await vi.advanceTimersByTimeAsync(0);
		expect(report).toHaveBeenCalledOnce();
		expect(members.known.has('ann')).toBe(false);

		await vi.advanceTimersByTimeAsync(10_000);

		expect(sdk.threads.fetchThread).toHaveBeenCalledTimes(2);
		expect(members.known.get('ann')).toBe(ann);
	});

	it('looks up once more for a member who joined while a lookup ran', async () => {
		const bob = {
			id: 'bob',
		} as IThreadMember;
		let answerFirst: (value: unknown) => void = () => {};
		const answers = [
			new Promise((resolve) => {
				answerFirst = resolve;
			}),
			Promise.resolve({
				members: [
					ann,
					bob,
				],
			}),
		];
		const { members, sdk } = setup(() => answers.shift() as Promise<unknown>);

		members.joined(thread, 'ann');
		members.joined(thread, 'bob');
		answerFirst({
			members: [
				ann,
			],
		});
		await vi.waitFor(() => expect(members.known.get('bob')).toBe(bob));

		expect(sdk.threads.fetchThread).toHaveBeenCalledTimes(2);
	});

	it('gives up after a few failed lookups', async () => {
		vi.useFakeTimers();
		const { members, sdk, report } = setup(async () => {
			throw new Error('forbidden');
		});

		members.joined(thread, 'ann');
		await vi.advanceTimersByTimeAsync(60_000);

		expect(sdk.threads.fetchThread).toHaveBeenCalledTimes(3);
		expect(report).toHaveBeenCalledTimes(3);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('stops trying once cleared', async () => {
		vi.useFakeTimers();
		const { members, sdk } = setup(async () => {
			throw new Error('offline');
		});

		members.joined(thread, 'ann');
		await vi.advanceTimersByTimeAsync(0);
		members.clear();
		await vi.advanceTimersByTimeAsync(30_000);

		expect(sdk.threads.fetchThread).toHaveBeenCalledOnce();
		expect(vi.getTimerCount()).toBe(0);
	});
});
