import { statusError, WidgetError } from '../shared/errors';
import { parseBody } from '../shared/parse-body';
import { WidgetErrorCode } from '../shared/types';
import { widgetHeaders } from '../shared/widget-headers';

// a login holds the token lock of every tab, so the link can't hang
const LINK_TIMEOUT = 30_000;

export interface LinkGuestOptions {
	baseUrl: string;
	clientId: string;
	deviceId: () => string;
}

// Moves the guest's chat to the customer. Sent with fetch: the sdk's axios
// would put the guest's token in place of the customer's.
export function createLinkGuest({
	baseUrl,
	clientId,
	deviceId,
}: LinkGuestOptions) {
	const url = `${baseUrl.replace(/\/+$/, '')}/v1/account/link`;

	return async (customerToken: string, guestToken: string): Promise<void> => {
		let response: Response;
		try {
			response = await fetch(url, {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json',
					'X-Webitel-Access': customerToken,
					...widgetHeaders(clientId, deviceId()),
				},
				body: JSON.stringify({
					guest_access_token: guestToken,
				}),
				signal: AbortSignal.timeout(LINK_TIMEOUT),
			});
		} catch (cause) {
			throw new WidgetError(WidgetErrorCode.Network, 'Network request failed', {
				cause,
			});
		}
		if (!response.ok) {
			throw statusError(
				response.status,
				parseBody(await response.text()),
				WidgetErrorCode.Auth,
			);
		}
	};
}
