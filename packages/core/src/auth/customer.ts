import { WidgetError } from '../shared/errors';
import { readString } from '../shared/read';
import { WidgetErrorCode } from '../shared/types';
import type { KeyValueStorage } from '../types/storage';
import type { LoginResult } from './types';

const CUSTOMER_KEY = 'customer';
// how long token requests wait for the customer's token after the guest was linked
const CUSTOMER_WAIT = 10_000;
const CUSTOMER_POLL = 100;

// The customer's token, a JWT from the site's identity provider, given to
// login(). Shared by all tabs through storage.
export function readCustomerToken(storage: KeyValueStorage): string | null {
	return storage.get(CUSTOMER_KEY);
}

export function saveCustomerToken(
	storage: KeyValueStorage,
	token: string,
): void {
	storage.set(CUSTOMER_KEY, token);
}

// What a login did, from the customer's token before it and the new one.
export function toLoginResult(
	previous: string | null,
	next: string,
): LoginResult {
	if (!previous) return 'linked';
	if (sameCustomer(previous, next)) return 'renewed';
	return 'switched';
}

export interface CustomerWait {
	// the server linked the guest: wait for the customer's token from now on
	start(): void;
	isWaiting(): boolean;
	// the customer's token once login() saved it, maybe in another tab
	token(): Promise<string>;
	stop(): void;
}

// After the server linked the guest, its token no longer works, and the
// customer's one comes from login(), in this tab or another. Until it comes,
// token requests wait for it, for a few seconds at most.
export function createCustomerWait(storage: KeyValueStorage): CustomerWait {
	let waitUntil: number | undefined;

	return {
		start() {
			if (readCustomerToken(storage)) return;
			waitUntil ??= Date.now() + CUSTOMER_WAIT;
		},
		isWaiting: () => waitUntil !== undefined,
		async token() {
			while (waitUntil !== undefined && Date.now() < waitUntil) {
				const customer = readCustomerToken(storage);
				if (customer) return customer;
				await new Promise((resolve) => setTimeout(resolve, CUSTOMER_POLL));
			}
			waitUntil = undefined;
			throw new WidgetError(
				WidgetErrorCode.Auth,
				'The guest was linked, but no customer token came',
			);
		},
		stop() {
			waitUntil = undefined;
		},
	};
}

// A token that can't be read counts as another customer: their chat is loaded again.
function sameCustomer(previous: string, next: string): boolean {
	if (previous === next) return true;
	const sub = jwtSubject(next);
	return sub !== undefined && sub === jwtSubject(previous);
}

function jwtSubject(jwt: string): string | undefined {
	const payload = jwt.split('.')[1];
	if (!payload) return undefined;
	try {
		const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
		return readString(JSON.parse(json), 'sub');
	} catch {
		return undefined;
	}
}
