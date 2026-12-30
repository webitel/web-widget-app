import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAuthApi } from './auth';
import type { AuthApiOptions } from './types';

describe('createAuthApi', () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it('stops waiting for a token request that never answers', async () => {
		vi.useFakeTimers();
		const auth = createAuthApi({
			account: {
				issueToken: () => new Promise(() => {}),
			},
			clientId: 'channel',
			deviceId: () => 'device',
		} as unknown as AuthApiOptions);

		const token = auth
			.token({
				refreshToken: 'refresh-1',
			})
			.catch((error: unknown) => error);
		await vi.advanceTimersByTimeAsync(30_000);

		expect(await token).toMatchObject({
			code: 'network',
		});
		expect(vi.getTimerCount()).toBe(0);
	});
});
