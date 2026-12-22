import { describe, expect, it, vi } from 'vitest';
import type { TokenGrant } from '../api/types';
import { createStorage } from '../shared/storage';
import type { TabLock } from '../shared/tab-lock';
import type { KeyValueStorage } from '../types/storage';
import { createTokenSource } from './index';

// Same behaviour as navigator.locks inside one test: tasks run one by one.
function createTestLock(): TabLock {
	let tail: Promise<unknown> = Promise.resolve();
	return (task) => {
		const run = tail.then(task);
		tail = run.catch(() => {});
		return run;
	};
}

function createServer() {
	const grants: TokenGrant[] = [];
	const issue = vi.fn(async (grant: TokenGrant) => {
		grants.push(grant);
		await new Promise((resolve) => setTimeout(resolve, 10));
		return {
			accessToken: `access-${grants.length}`,
			refreshToken: `refresh-${grants.length}`,
			expiresIn: 3600,
		};
	});
	return {
		grants,
		issue,
	};
}

function openTab(
	storage: KeyValueStorage,
	lock: TabLock,
	issue: ReturnType<typeof createServer>['issue'],
) {
	return createTokenSource({
		auth: {
			issuer: 'https://site.example',
		},
		storage,
		lock,
		issue,
		onRefresh() {},
	});
}

describe('token source in several tabs', () => {
	it('gives two tabs opened at once one guest and one token', async () => {
		const storage = createStorage({
			backend: null,
		});
		const lock = createTestLock();
		const server = createServer();
		const first = openTab(storage, lock, server.issue);
		const second = openTab(storage, lock, server.issue);

		const tokens = await Promise.all([
			first.getToken(),
			second.getToken(),
		]);

		expect(tokens).toEqual([
			'access-1',
			'access-1',
		]);
		expect(server.issue).toHaveBeenCalledTimes(1);
		first.stop();
		second.stop();
	});

	it('takes the token another tab has just refreshed', async () => {
		const storage = createStorage({
			backend: null,
		});
		const lock = createTestLock();
		const server = createServer();
		const first = openTab(storage, lock, server.issue);
		await first.getToken();
		const second = openTab(storage, lock, server.issue);

		first.invalidate();
		expect(await first.getToken()).toBe('access-2');
		second.invalidate();
		expect(await second.getToken()).toBe('access-2');

		expect(server.issue).toHaveBeenCalledTimes(2);
		first.stop();
		second.stop();
	});

	it('does not reuse a stored token the server rejected', async () => {
		const storage = createStorage({
			backend: null,
		});
		const server = createServer();
		const tab = openTab(storage, createTestLock(), server.issue);
		await tab.getToken();

		tab.invalidate();

		expect(await tab.getToken()).toBe('access-2');
		expect(server.grants[1]).toEqual({
			refreshToken: 'refresh-1',
		});
		tab.stop();
	});

	it('waits for the customer token another tab logs in with, after the guest was linked', async () => {
		vi.useFakeTimers();
		try {
			const storage = createStorage({
				backend: null,
			});
			const lock = createTestLock();
			const server = createServer();
			const linked = openTab(storage, lock, server.issue);
			const loggingIn = openTab(storage, lock, server.issue);
			const guest = loggingIn.getToken();
			await vi.advanceTimersByTimeAsync(10);
			await guest;
			const link = vi.fn(async () => {});

			const result = loggingIn.login('customer-jwt', link);
			await vi.advanceTimersByTimeAsync(0);
			linked.guestLinked();
			const token = linked.getToken();
			await vi.advanceTimersByTimeAsync(100);

			expect(await result).toBe('linked');
			expect(link).toHaveBeenCalledWith('access-1');
			expect(await token).toBe('customer-jwt');
			expect(storage.get('token')).toBeNull();
			expect(storage.get('guest')).toBeNull();
			expect(server.issue).toHaveBeenCalledTimes(1);
		} finally {
			vi.useRealTimers();
		}
	});

	it('fails the wait when no tab logs in, then goes on as a new guest', async () => {
		vi.useFakeTimers();
		try {
			const storage = createStorage({
				backend: null,
			});
			const server = createServer();
			const tab = openTab(storage, createTestLock(), server.issue);
			const guest = tab.getToken();
			await vi.advanceTimersByTimeAsync(10);
			await guest;
			const linkedGuest = storage.get('guest');

			tab.guestLinked();
			const token = tab.getToken().catch((error: unknown) => error);
			await vi.advanceTimersByTimeAsync(10_000);

			expect(await token).toMatchObject({
				code: 'auth',
			});
			const next = tab.getToken();
			await vi.advanceTimersByTimeAsync(10);
			expect(await next).toBe('access-2');
			expect(storage.get('guest')).not.toBe(linkedGuest);
		} finally {
			vi.useRealTimers();
		}
	});

	it('stops waiting on reset, without an unhandled rejection', async () => {
		vi.useFakeTimers();
		try {
			const storage = createStorage({
				backend: null,
			});
			const tab = openTab(storage, createTestLock(), createServer().issue);

			tab.guestLinked();
			const token = tab.getToken().catch((error: unknown) => error);
			tab.reset();
			tab.guestLinked();
			tab.stop();
			await vi.advanceTimersByTimeAsync(10_000);

			expect(await token).toMatchObject({
				code: 'auth',
			});
			expect(vi.getTimerCount()).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});

	it('links a guest once when two tabs log in at the same time', async () => {
		const storage = createStorage({
			backend: null,
		});
		const lock = createTestLock();
		const server = createServer();
		const first = openTab(storage, lock, server.issue);
		const second = openTab(storage, lock, server.issue);
		await first.getToken();
		const link = vi.fn(
			() => new Promise<void>((resolve) => setTimeout(resolve, 10)),
		);

		const results = await Promise.all([
			first.login('customer-jwt', link),
			second.login('customer-jwt', link),
		]);

		expect(results).toEqual([
			'linked',
			'renewed',
		]);
		expect(link).toHaveBeenCalledTimes(1);
		expect(link).toHaveBeenCalledWith('access-1');
	});

	it('skips the link before a guest exists and keeps the guest when it fails', async () => {
		const storage = createStorage({
			backend: null,
		});
		const tab = openTab(storage, createTestLock(), createServer().issue);
		const link = vi.fn(async () => {});

		expect(await tab.login('customer-jwt', link)).toBe('linked');
		expect(link).not.toHaveBeenCalled();
		expect(await tab.getToken()).toBe('customer-jwt');

		storage.remove('customer');
		await tab.getToken();
		const failure = new Error('refused');
		await expect(
			tab.login('customer-jwt', async () => {
				throw failure;
			}),
		).rejects.toBe(failure);
		expect(await tab.getToken()).toBe('access-1');
	});

	it('stops refreshing the guest in another tab after login', async () => {
		vi.useFakeTimers();
		try {
			const storage = createStorage({
				backend: null,
			});
			const lock = createTestLock();
			const server = createServer();
			const other = openTab(storage, lock, server.issue);
			const loggingIn = openTab(storage, lock, server.issue);
			const token = other.getToken();
			await vi.advanceTimersByTimeAsync(10);
			await token;
			await loggingIn.login('customer-jwt', async () => {});

			await vi.advanceTimersByTimeAsync(3_600_000);

			expect(server.issue).toHaveBeenCalledTimes(1);
			expect(storage.get('guest')).toBeNull();
			expect(storage.get('token')).toBeNull();
			expect(await other.getToken()).toBe('customer-jwt');
		} finally {
			vi.useRealTimers();
		}
	});

	it('tells a fresh token of the same customer from another customer', async () => {
		const storage = createStorage({
			backend: null,
		});
		const tab = openTab(storage, createTestLock(), createServer().issue);
		const link = async () => {};

		await tab.login(jwt('alice', 1), link);

		expect(await tab.login(jwt('alice', 2), link)).toBe('renewed');
		expect(await tab.login(jwt('bob', 1), link)).toBe('switched');
		expect(await tab.login('opaque-1', link)).toBe('switched');
		expect(await tab.login('opaque-1', link)).toBe('renewed');
		expect(await tab.login('opaque-2', link)).toBe('switched');
	});
});

function jwt(sub: string, issued: number): string {
	const payload = btoa(
		JSON.stringify({
			sub,
			iat: issued,
		}),
	)
		.replace(/=+$/, '')
		.replace(/\+/g, '-')
		.replace(/\//g, '_');
	return `e30.${payload}.signature`;
}
