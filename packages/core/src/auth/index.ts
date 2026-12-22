import type { IdentityClaims, IssuedToken } from '../api/types';
import { WidgetError } from '../shared/errors';
import { readNumber, readString } from '../shared/read';
import { WidgetErrorCode } from '../shared/types';
import type { IdentityAuth, WidgetUser } from '../types/auth';
import type { KeyValueStorage } from '../types/storage';
import type {
	LinkGuest,
	LoginResult,
	StoredToken,
	TokenSource,
	TokenSourceOptions,
} from './types';

const TOKEN_KEY = 'token';
const GUEST_KEY = 'guest';
const CUSTOMER_KEY = 'customer';
const GUEST_NAME = 'Guest';
const REFRESH_MARGIN = 60_000;
const CUSTOMER_WAIT = 10_000;
const CUSTOMER_POLL = 100;

export function createTokenSource(options: TokenSourceOptions): TokenSource {
	const { auth } = options;
	if ('getToken' in auth) {
		return {
			getToken: () => auth.getToken(),
			invalidate() {},
			stop() {},
			reset() {},
			async login() {
				throw new WidgetError(
					WidgetErrorCode.BadRequest,
					'Login needs identity auth: the app gives the token itself',
				);
			},
			guestLinked() {},
		};
	}
	return createIdentityTokenSource(auth, options);
}

function createIdentityTokenSource(
	auth: IdentityAuth,
	{ storage, lock, issue, onRefresh }: TokenSourceOptions,
): TokenSource {
	let token = readStoredToken(storage);
	let pending: Promise<StoredToken> | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	// after the server linked the guest, until when the customer's token is awaited
	let customerDue: number | undefined;

	const customerToken = () => storage.get(CUSTOMER_KEY);

	const claims = (): IdentityClaims => {
		const user: WidgetUser = auth.user ?? {
			sub: guestSub(storage),
		};
		return {
			...user,
			name: user.name ?? GUEST_NAME,
			iss: auth.issuer,
		};
	};

	// Sub without creating a guest: creating happens only under the tab lock.
	const knownSub = () => auth.user?.sub ?? storage.get(GUEST_KEY);

	const isUsable = (
		stored: StoredToken | undefined,
		sub: string | null,
	): stored is StoredToken =>
		stored !== undefined &&
		stored.sub === sub &&
		(stored.expiresAt === undefined ||
			stored.expiresAt - REFRESH_MARGIN > Date.now());

	const save = (issued: IssuedToken, sub: string): StoredToken => {
		token = {
			sub,
			accessToken: issued.accessToken,
			refreshToken: issued.refreshToken,
			expiresAt:
				issued.expiresIn === undefined
					? undefined
					: Date.now() + issued.expiresIn * 1000,
		};
		storage.set(TOKEN_KEY, JSON.stringify(token));
		schedule();
		return token;
	};

	// Another tab may have already got a fresh token.
	const adoptStored = (sub: string): StoredToken | undefined => {
		const stored = readStoredToken(storage);
		if (!isUsable(stored, sub)) return undefined;
		if (stored.accessToken === token?.accessToken) return undefined;
		token = stored;
		schedule();
		return stored;
	};

	const obtain = async (): Promise<StoredToken> => {
		const identity = claims();
		const adopted = adoptStored(identity.sub);
		if (adopted) return adopted;
		const refreshToken =
			token?.sub === identity.sub ? token.refreshToken : undefined;
		if (refreshToken) {
			const refreshed = await issue({
				refreshToken,
			}).catch(() => undefined);
			if (refreshed) return save(refreshed, identity.sub);
		}
		return save(
			await issue({
				identity,
			}),
			identity.sub,
		);
	};

	const refresh = () => {
		pending ??= lock(obtain).finally(() => {
			pending = undefined;
		});
		return pending;
	};

	const schedule = () => {
		clearTimeout(timer);
		if (token?.expiresAt === undefined) return;
		timer = setTimeout(
			() => {
				// another tab logged in: the guest is gone
				if (customerToken()) forgetGuest();
				else refresh().then(onRefresh, () => {});
			},
			Math.max(0, token.expiresAt - REFRESH_MARGIN - Date.now()),
		);
	};

	// This tab no longer uses the guest.
	const stopGuest = () => {
		clearTimeout(timer);
		timer = undefined;
		token = undefined;
	};

	// No tab uses the guest any more.
	const forgetGuest = () => {
		stopGuest();
		storage.remove(TOKEN_KEY);
		storage.remove(GUEST_KEY);
	};

	const guestToken = async () => {
		if (isUsable(token, knownSub())) {
			if (timer === undefined) schedule();
			return token.accessToken;
		}
		return (await refresh()).accessToken;
	};

	const awaitCustomer = async () => {
		while (customerDue !== undefined && Date.now() < customerDue) {
			const linked = customerToken();
			if (linked) return linked;
			await new Promise((resolve) => setTimeout(resolve, CUSTOMER_POLL));
		}
		customerDue = undefined;
		throw new WidgetError(
			WidgetErrorCode.Auth,
			'The guest was linked, but no customer token came',
		);
	};

	const getToken = async () => {
		const customer = customerToken();
		if (customer) return customer;
		if (customerDue !== undefined) return awaitCustomer();
		return guestToken();
	};

	const login = async (next: string, link: LinkGuest): Promise<LoginResult> => {
		// Taken before the lock: a fresh guest token may need the lock itself.
		const hasGuest = !customerToken() && (token ?? readStoredToken(storage));
		const guest = hasGuest ? await guestToken() : undefined;
		return lock(async () => {
			const previous = customerToken();
			// another tab may have linked this guest while we waited for the lock
			if (!previous && guest) await link(guest);
			forgetGuest();
			storage.set(CUSTOMER_KEY, next);
			if (!previous) return 'linked';
			return sameCustomer(previous, next) ? 'renewed' : 'switched';
		});
	};

	return {
		getToken,
		invalidate() {
			if (token) token.expiresAt = 0;
		},
		stop() {
			clearTimeout(timer);
			timer = undefined;
			customerDue = undefined;
		},
		reset() {
			stopGuest();
			customerDue = undefined;
		},
		login,
		guestLinked() {
			forgetGuest();
			if (!customerToken()) customerDue ??= Date.now() + CUSTOMER_WAIT;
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
		return readString(
			JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))),
			'sub',
		);
	} catch {
		return undefined;
	}
}

function guestSub(storage: KeyValueStorage): string {
	const existing = storage.get(GUEST_KEY);
	if (existing) return existing;
	const sub = crypto.randomUUID();
	storage.set(GUEST_KEY, sub);
	return sub;
}

function readStoredToken(storage: KeyValueStorage): StoredToken | undefined {
	let source: unknown;
	try {
		source = JSON.parse(storage.get(TOKEN_KEY) ?? 'null');
	} catch {
		return undefined;
	}
	const sub = readString(source, 'sub');
	const accessToken = readString(source, 'accessToken');
	if (!sub || !accessToken) return undefined;
	return {
		sub,
		accessToken,
		refreshToken: readString(source, 'refreshToken'),
		expiresAt: readNumber(source, 'expiresAt'),
	};
}
