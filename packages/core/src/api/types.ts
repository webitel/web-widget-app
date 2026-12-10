import type { HttpClient } from '../transport/types';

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
	http: HttpClient;
	clientId: string;
}
