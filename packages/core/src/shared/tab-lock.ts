import { WidgetError } from './errors';
import { WidgetErrorCode } from './types';

export type TabLock = <T>(task: () => Promise<T>) => Promise<T>;

// How long a tab waits while another one holds the lock. The holder's token
// request times out at 30 s; the rest is a captcha the guest may be solving.
const LOCK_WAIT = 120_000;

// Runs one task at a time across all tabs of the site.
export function createTabLock(name: string, wait: number = LOCK_WAIT): TabLock {
	return async (task) => {
		const locks = globalThis.navigator?.locks;
		if (!locks) return task();
		try {
			return await locks.request(
				name,
				{
					signal: AbortSignal.timeout(wait),
				},
				task,
			);
		} catch (error) {
			if (error instanceof DOMException && error.name === 'TimeoutError') {
				throw new WidgetError(
					WidgetErrorCode.Network,
					'Another tab held the token lock too long',
					{
						cause: error,
					},
				);
			}
			throw error;
		}
	};
}
