import type { AccountModel, AccountTokenParams } from '@webitel/chat-web-sdk';
import { toRequestError, WidgetError } from '../shared/errors';
import { readNumber } from '../shared/read';
import { withTimeout } from '../shared/timeout';
import { WidgetErrorCode } from '../shared/types';
import type { CaptchaOptions } from '../types/auth';
import type {
	AuthApiOptions,
	AuthEndpoints,
	IssuedToken,
	TokenGrant,
} from './types';

const CAPTCHA_ACTION = 'login';
// the token request holds the token lock of every tab, so it can't hang; the
// sdk's issueToken takes no signal, so the wait for it ends instead
const TOKEN_TIMEOUT = 30_000;

export function createAuthApi({
	account,
	clientId,
	deviceId,
	captcha,
}: AuthApiOptions): AuthEndpoints {
	// issueToken goes past the sdk's axios instance and its interceptor,
	// so the widget's headers are given here
	const tokenHeaders = async (): Promise<Record<string, string>> => {
		const headers: Record<string, string> = {
			'X-Webitel-Client': clientId,
			'X-Webitel-Device': deviceId(),
		};
		if (captcha) {
			const header = captcha.header ?? 'X-Webitel-Captcha';
			headers[header] = await captchaToken(captcha);
		}
		return headers;
	};

	const requestToken = async (
		params: AccountTokenParams,
		headers: Record<string, string>,
	): Promise<AccountModel> => {
		try {
			return await withTimeout(
				account.issueToken(params, {
					headers,
				}),
				TOKEN_TIMEOUT,
				() =>
					new WidgetError(WidgetErrorCode.Network, 'Token request timed out'),
			);
		} catch (error) {
			throw toRequestError(error);
		}
	};

	return {
		async token(grant) {
			const headers = await tokenHeaders();
			const response = await requestToken(
				{
					clientId,
					...toTokenParams(grant),
				},
				headers,
			);
			return toIssuedToken(response);
		},
	};
}

function toIssuedToken(response: AccountModel): IssuedToken {
	const accessToken = response.token?.accessToken;
	if (!accessToken) {
		throw new WidgetError(
			WidgetErrorCode.Auth,
			'Token response has no access token',
			{
				details: response,
			},
		);
	}
	return {
		accessToken,
		refreshToken: response.token?.refreshToken,
		// the gateway may send this int64 as a string
		expiresIn: readNumber(response.token, 'expiresIn'),
	};
}

async function captchaToken(captcha: CaptchaOptions): Promise<string> {
	try {
		return await captcha.provider.getToken(CAPTCHA_ACTION);
	} catch (cause) {
		throw new WidgetError(
			WidgetErrorCode.Captcha,
			'Failed to get captcha token',
			{
				cause,
			},
		);
	}
}

function toTokenParams(grant: TokenGrant): AccountTokenParams {
	if ('refreshToken' in grant) {
		return {
			refreshToken: grant.refreshToken,
		};
	}
	const { identity } = grant;
	return {
		identity: {
			sub: identity.sub,
			iss: identity.iss,
			name: identity.name,
			...(identity.email && {
				email: identity.email,
			}),
			...(identity.phone && {
				phoneNumber: identity.phone,
			}),
			...(identity.locale && {
				locale: identity.locale,
			}),
		},
	};
}
