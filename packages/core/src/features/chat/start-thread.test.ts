import type { ChatMessage } from '@webitel/chat-web-sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FeatureContext } from '../types';
import { startThread } from './start-thread';

const message = {
	id: 's-1',
	sendId: 's-1',
	threadId: '',
	type: 'text',
	body: 'Hello',
	createdAt: 0,
} as ChatMessage;

function context(
	send: () => Promise<unknown>,
	threads: Array<{
		id: string;
	}> = [],
) {
	const listeners = new Set<string>();
	const ctx = {
		sdk: {
			messages: {
				sendTextMessage: vi.fn(send),
			},
			threads: {
				fetchThread: vi.fn(async (id: string) => ({
					id,
				})),
				fetchThreads: vi.fn(async () => ({
					items: threads,
				})),
			},
		},
		session: {
			variables: {},
		},
		socket: {
			client: {
				onMessage: (name: string) => {
					listeners.add(name);
					return () => listeners.delete(name);
				},
			},
		},
	} as unknown as FeatureContext;
	return {
		ctx,
		listeners,
	};
}

const { signal } = new AbortController();

describe('startThread', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('fails when the thread never shows up on the socket, and stops listening', async () => {
		vi.useFakeTimers();
		const { ctx, listeners } = context(async () => ({}));

		const started = startThread(ctx, message, signal).catch(
			(error: unknown) => error,
		);
		await vi.advanceTimersByTimeAsync(30_000);

		expect(await started).toMatchObject({
			code: 'network',
		});
		expect(listeners.size).toBe(0);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('finds the thread when the socket missed its event', async () => {
		vi.useFakeTimers();
		const { ctx, listeners } = context(
			async () => ({}),
			[
				{
					id: 'thread-1',
				},
			],
		);

		const started = startThread(ctx, message, signal);
		await vi.advanceTimersByTimeAsync(30_000);

		expect(await started).toEqual({
			id: 'thread-1',
		});
		expect(ctx.sdk.threads.fetchThread).not.toHaveBeenCalled();
		expect(listeners.size).toBe(0);
	});

	it('stops listening when the send fails', async () => {
		vi.useFakeTimers();
		const failure = new Error('offline');
		const { ctx, listeners } = context(async () => {
			throw failure;
		});

		await expect(startThread(ctx, message, signal)).rejects.toBe(failure);
		expect(listeners.size).toBe(0);
		expect(vi.getTimerCount()).toBe(0);
	});
});
