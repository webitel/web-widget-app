import type { IssuedToken, TokenGrant } from '../api/types';
import type { TabLock } from '../shared/tab-lock';
import type { TokenProvider } from '../transport/types';
import type { AuthProvider, IdentityAuth } from '../types/auth';
import type { KeyValueStorage } from '../types/storage';

export interface TokenSource extends TokenProvider {
	stop(): void;
	reset(): void;
	// Links the guest, if any, once across tabs; then every tab uses the customer's
	// token. False for a fresh token of the same customer: the chat stays as it is.
	login(token: string, link: LinkGuest): Promise<boolean>;
	// the server linked the guest: its token no longer works
	guestLinked(): void;
}

export type LinkGuest = (guestToken: string) => Promise<void>;

export interface TokenSourceOptions {
	auth: AuthProvider | IdentityAuth;
	storage: KeyValueStorage;
	lock: TabLock;
	issue: (grant: TokenGrant) => Promise<IssuedToken>;
	onRefresh: () => void;
}

export interface StoredToken {
	sub: string;
	accessToken: string;
	refreshToken: string | undefined;
	expiresAt: number | undefined;
}
