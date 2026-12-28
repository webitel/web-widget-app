import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTabLock } from './tab-lock';

describe('createTabLock', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('stops waiting for a lock another tab holds too long', async () => {
		// another tab holds the lock: a request only ends when its signal aborts
		vi.stubGlobal('navigator', {
			locks: {
				request: (
					_name: string,
					{
						signal,
					}: {
						signal: AbortSignal;
					},
				) =>
					new Promise((_, reject) => {
						signal.addEventListener('abort', () => reject(signal.reason));
					}),
			},
		});
		const task = vi.fn(async () => 'token');

		const result = await createTabLock(
			'token',
			20,
		)(task).catch((error: unknown) => error);

		expect(result).toMatchObject({
			code: 'network',
		});
		expect(task).not.toHaveBeenCalled();
	});
});
