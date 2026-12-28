// An unsigned customer's JWT; another `issued` makes a fresh token of the same customer.
export function mockJwt(sub: string, issued: number): string {
	const payload = btoa(
		JSON.stringify({
			sub,
			iat: issued,
		}),
	)
		.replace(/=+$/, '')
		.replace(/\+/g, '-')
		.replace(/\//g, '_');
	return `e30.${payload}.signature`;
}
