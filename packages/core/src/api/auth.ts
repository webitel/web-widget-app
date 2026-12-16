import type { AccountTokenParams } from '@webitel/chat-web-sdk';
import { WidgetError } from '../shared/errors';
import { readNumber } from '../shared/read';
import { WidgetErrorCode } from '../shared/types';
import { toRequestError } from '../transport/sdk';
import type { CaptchaOptions } from '../types/auth';
import type { AuthApiOptions, AuthEndpoints, TokenGrant } from './types';

const CAPTCHA_ACTION = 'login';

export function createAuthApi({
	account,
	clientId,
	deviceId,
	captcha,
}: AuthApiOptions): AuthEndpoints {
	return {
		async token(grant) {
			const headers: Record<string, string> = {
				'X-Webitel-Client': clientId,
				'X-Webitel-Device': deviceId(),
			};
			if (captcha) {
				const header = captcha.header ?? 'X-Webitel-Captcha';
				headers[header] = await captchaToken(captcha);
			}

			let response: Awaited<ReturnType<typeof account.issueToken>>;
			try {
				response = await account.issueToken(
					{
						clientId,
						...toTokenParams(grant),
					},
					{
						headers,
					},
				);
			} catch (error) {
				throw toRequestError(error);
			}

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
		},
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
