import type { Sdk } from '../transport/sdk';
import type { CaptchaOptions } from '../types/auth';

export interface IdentityClaims {
	sub: string;
	iss: string;
	name: string;
	email?: string | undefined;
	phone?: string | undefined;
	locale?: string | undefined;
}

export type TokenGrant =
	| {
			identity: IdentityClaims;
	  }
	| {
			refreshToken: string;
	  };

export interface IssuedToken {
	accessToken: string;
	refreshToken: string | undefined;
	expiresIn: number | undefined;
}

export interface AuthEndpoints {
	token(grant: TokenGrant): Promise<IssuedToken>;
}

export interface AuthApiOptions {
	account: Sdk['account'];
	clientId: string;
	deviceId: () => string;
	captcha?: CaptchaOptions | undefined;
}
