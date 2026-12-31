import { readString } from '../shared/read';
import type { KeyValueStorage } from '../types/storage';

const CUSTOMER_KEY = 'customer';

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

// A token that can't be read counts as another customer: their chat is loaded again.
export function isSameCustomer(previous: string, next: string): boolean {
	if (previous === next) return true;
	const subject = jwtSubject(next);
	return subject !== undefined && subject === jwtSubject(previous);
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
