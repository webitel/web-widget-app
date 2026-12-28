import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockJwt } from '../../../../mocks/jwt';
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

afterEach(() => {
	vi.useRealTimers();
});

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

	it('takes the customer token another tab logs in with, after the guest was linked', async () => {
		const storage = createStorage({
			backend: null,
		});
		const lock = createTestLock();
		const server = createServer();
		const linked = openTab(storage, lock, server.issue);
		const loggingIn = openTab(storage, lock, server.issue);
		await loggingIn.getToken();
		let token: Promise<string> | undefined;
		const link = vi.fn(async () => {
			linked.guestLinked();
			token = linked.getToken();
		});

		await loggingIn.login('customer-jwt', link);

		expect(link).toHaveBeenCalledWith('access-1');
		expect(await token).toBe('customer-jwt');
		expect(storage.get('token')).toBeNull();
		expect(storage.get('guest')).toBeNull();
		expect(server.issue).toHaveBeenCalledTimes(1);
	});

	it('creates no guest in a tab opened during a login', async () => {
		const storage = createStorage({
			backend: null,
		});
		const lock = createTestLock();
		const server = createServer();
		const loggingIn = openTab(storage, lock, server.issue);
		const opened = openTab(storage, lock, server.issue);

		const login = loggingIn.login('customer-jwt', async () => {});
		const token = opened.getToken();

		await login;
		expect(await token).toBe('customer-jwt');
		expect(server.issue).not.toHaveBeenCalled();
		expect(storage.get('token')).toBeNull();
		expect(storage.get('guest')).toBeNull();
	});

	it('goes on as a new guest when the guest was linked and no tab logs in', async () => {
		const storage = createStorage({
			backend: null,
		});
		const tab = openTab(storage, createTestLock(), createServer().issue);
		await tab.getToken();
		const linkedGuest = storage.get('guest');

		tab.guestLinked();

		expect(await tab.getToken()).toBe('access-2');
		expect(storage.get('guest')).not.toBe(linkedGuest);
		tab.stop();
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
			true,
			false,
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

		expect(await tab.login('customer-jwt', link)).toBe(true);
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
	});

	it('tells a fresh token of the same customer from another customer', async () => {
		const storage = createStorage({
			backend: null,
		});
		const tab = openTab(storage, createTestLock(), createServer().issue);
		const link = async () => {};

		await tab.login(mockJwt('alice', 1), link);

		expect(await tab.login(mockJwt('alice', 2), link)).toBe(false);
		expect(await tab.login(mockJwt('bob', 1), link)).toBe(true);
		expect(await tab.login('opaque-1', link)).toBe(true);
		expect(await tab.login('opaque-1', link)).toBe(false);
		expect(await tab.login('opaque-2', link)).toBe(true);
	});
});
