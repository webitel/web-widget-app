import { statusError, tokenError, WidgetError } from '../shared/errors';
import { parseBody } from '../shared/parse-body';
import { WidgetErrorCode } from '../shared/types';
import type {
	HttpClient,
	HttpClientOptions,
	HttpRequest,
	Query,
} from './types';
import { upload } from './upload';

const CAPTCHA_ACTION = 'login';

interface HeaderOptions {
	anonymous?: boolean | undefined;
	captcha?: boolean | undefined;
}

export function createHttpClient(options: HttpClientOptions): HttpClient {
	const baseUrl = options.baseUrl.replace(/\/+$/, '');
	const tokenHeader = options.tokenHeader ?? 'X-Webitel-Access';
	const captchaHeader = options.captcha?.header ?? 'X-Webitel-Captcha';

	// `path` is either relative to baseUrl or a full URL (the media endpoint
	// is not under baseUrl)
	const buildUrl = (path: string, query: Query = {}) => {
		let url: string;
		if (path.startsWith('http://') || path.startsWith('https://')) {
			url = path;
		} else {
			url = `${baseUrl}/${path.replace(/^\/+/, '')}`;
		}

		const search = new URLSearchParams();
		for (const [key, value] of Object.entries(query)) {
			if (value !== undefined) search.set(key, String(value));
		}
		const queryString = search.toString();
		if (queryString) {
			url += `?${queryString}`;
		}
		return url;
	};

	const buildHeaders = async ({ anonymous, captcha }: HeaderOptions) => {
		const headers: Record<string, string> = {
			'X-Webitel-Client': options.clientId,
			'X-Webitel-Device': options.deviceId(),
		};

		if (!anonymous) {
			try {
				headers[tokenHeader] = await options.token.getToken();
			} catch (cause) {
				throw tokenError(cause);
			}
		}

		if (captcha && options.captcha) {
			try {
				headers[captchaHeader] =
					await options.captcha.provider.getToken(CAPTCHA_ACTION);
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

		return headers;
	};

	const send = async (request: HttpRequest) => {
		const headers = await buildHeaders(request);
		let body: BodyInit | null = null;

		if (request.body instanceof FormData || request.body instanceof Blob) {
			body = request.body;
		} else if (request.body !== undefined) {
			headers['Content-Type'] = 'application/json';
			body = JSON.stringify(request.body);
		}

		try {
			return await fetch(buildUrl(request.path, request.query), {
				method: request.method ?? 'GET',
				headers,
				body,
				signal: request.signal ?? null,
			});
		} catch (cause) {
			if (request.signal?.aborted) throw cause;
			throw new WidgetError(WidgetErrorCode.Network, 'Network request failed', {
				cause,
			});
		}
	};

	return {
		async request(request) {
			let response = await send(request);
			if (response.status === 401 && !request.anonymous) {
				options.token.invalidate();
				response = await send(request);
			}

			const details = parseBody(await response.text());
			if (!response.ok)
				throw statusError(response.status, details, WidgetErrorCode.Unknown);
			return details;
		},
		async upload(request) {
			return upload({
				...request,
				method: request.method ?? 'POST',
				url: buildUrl(request.path, request.query),
				headers: await buildHeaders({}),
			});
		},
	};
}
