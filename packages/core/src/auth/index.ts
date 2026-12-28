import type { IdentityClaims, IssuedToken } from '../api/types';
import { WidgetError } from '../shared/errors';
import { readNumber, readString } from '../shared/read';
import { WidgetErrorCode } from '../shared/types';
import type { IdentityAuth, WidgetUser } from '../types/auth';
import type { KeyValueStorage } from '../types/storage';
import {
	createCustomerWait,
	readCustomerToken,
	saveCustomerToken,
	toLoginResult,
} from './customer';
import type {
	LinkGuest,
	LoginResult,
	StoredToken,
	TokenSource,
	TokenSourceOptions,
} from './types';

const TOKEN_KEY = 'token';
const GUEST_KEY = 'guest';
const GUEST_NAME = 'Guest';
const REFRESH_MARGIN = 60_000;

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
	const customerWait = createCustomerWait(storage);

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
				if (readCustomerToken(storage)) forgetGuest();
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

	// The customer's token once one logged in; until then the guest's.
	const getToken = async () => {
		const customer = readCustomerToken(storage);
		if (customer) return customer;
		if (customerWait.isWaiting()) return customerWait.token();
		return guestToken();
	};

	// The guest's token to link to the customer: none when there is no guest,
	// or when a customer has logged in already.
	const guestToLink = async () => {
		if (readCustomerToken(storage)) return undefined;
		const hasGuest =
			token !== undefined || readStoredToken(storage) !== undefined;
		if (!hasGuest) return undefined;
		return guestToken();
	};

	const login = async (
		customer: string,
		link: LinkGuest,
	): Promise<LoginResult> => {
		// taken before the lock: getting a fresh guest token may need the lock itself
		const guest = await guestToLink();
		return lock(async () => {
			const previous = readCustomerToken(storage);
			// another tab may have linked this guest while this one waited for the lock
			if (!previous && guest) await link(guest);
			forgetGuest();
			saveCustomerToken(storage, customer);
			return toLoginResult(previous, customer);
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
			customerWait.stop();
		},
		reset() {
			stopGuest();
			customerWait.stop();
		},
		login,
		guestLinked() {
			forgetGuest();
			customerWait.start();
		},
	};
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
