import { MessageUploadError } from '@webitel/chat-web-sdk';
import { readString } from './read';
import { WidgetErrorCode, type WidgetErrorOptions } from './types';

const userErrors: readonly WidgetErrorCode[] = [
	WidgetErrorCode.ForbiddenFile,
	WidgetErrorCode.FileTooLarge,
	WidgetErrorCode.RateLimited,
];

export class WidgetError extends Error {
	readonly code: WidgetErrorCode;
	readonly status: number | undefined;
	readonly reason: string | undefined;
	readonly details: unknown;
	readonly technical: boolean;

	constructor(
		code: WidgetErrorCode,
		message: string,
		options: WidgetErrorOptions = {},
	) {
		super(message, {
			cause: options.cause,
		});
		this.name = 'WidgetError';
		this.code = code;
		this.status = options.status;
		this.reason = options.reason;
		this.details = options.details;
		this.technical = !userErrors.includes(code);
	}
}

export function toWidgetError(error: unknown): WidgetError {
	if (error instanceof WidgetError) return error;
	return new WidgetError(
		WidgetErrorCode.Unknown,
		error instanceof Error ? error.message : String(error),
		{
			cause: error,
		},
	);
}

// The backend marks captcha errors on /token only in detail, e.g. api.auth.captcha_failed.
const CAPTCHA_REASON = 'api.auth.captcha_';

export function statusError(
	status: number,
	details: unknown,
	fallback: WidgetErrorCode,
): WidgetError {
	const reason = readReason(details);
	return new WidgetError(
		reason?.startsWith(CAPTCHA_REASON)
			? WidgetErrorCode.Captcha
			: codeFromStatus(status, fallback),
		`Request failed with status ${status}`,
		{
			status,
			reason,
			details,
		},
	);
}

function codeFromStatus(
	status: number,
	fallback: WidgetErrorCode,
): WidgetErrorCode {
	if (status === 400 || status === 422) return WidgetErrorCode.BadRequest;
	if (status === 401) return WidgetErrorCode.Auth;
	if (status === 403) return WidgetErrorCode.Forbidden;
	if (status === 404) return WidgetErrorCode.NotFound;
	if (status === 413) return WidgetErrorCode.FileTooLarge;
	if (status === 429) return WidgetErrorCode.RateLimited;
	if (status >= 500) return WidgetErrorCode.Server;
	return fallback;
}

function codeFromUploadStatus(status: number): WidgetErrorCode {
	// 422: the domain's file policy, 403: the antivirus
	if (status === 422 || status === 403) return WidgetErrorCode.ForbiddenFile;
	if (status === 413) return WidgetErrorCode.FileTooLarge;
	if (status === 401) return WidgetErrorCode.Auth;
	if (status === 429) return WidgetErrorCode.RateLimited;
	return WidgetErrorCode.UploadFailed;
}

function readReason(details: unknown): string | undefined {
	return readString(details, 'message') ?? readString(details, 'detail');
}

interface RequestError {
	isAxiosError: true;
	code?: string;
	config?: {
		signal?: AbortSignal;
	};
	response?: {
		status: number;
		data: unknown;
	};
}

function isRequestError(error: unknown): error is RequestError {
	return (
		typeof error === 'object' &&
		error !== null &&
		'isAxiosError' in error &&
		error.isAxiosError === true
	);
}

// A canceled request becomes the reason of the caller's signal, an AbortError
// like a canceled fetch. An error of anything but a request is left as it is.
export function toRequestError(error: unknown): unknown {
	if (error instanceof MessageUploadError) return toUploadError(error.cause);
	if (!isRequestError(error)) return error;
	if (error.code === 'ERR_CANCELED') {
		return error.config?.signal?.reason ?? error;
	}
	if (!error.response) {
		return new WidgetError(WidgetErrorCode.Network, 'Network request failed', {
			cause: error,
		});
	}
	return statusError(
		error.response.status,
		error.response.data,
		WidgetErrorCode.Unknown,
	);
}

// a file that did not upload gets a code the guest can be told about
function toUploadError(cause: unknown): unknown {
	if (!isRequestError(cause) || !cause.response) return toRequestError(cause);

	const { status, data } = cause.response;
	return new WidgetError(
		codeFromUploadStatus(status),
		`Upload failed with status ${status}`,
		{
			status,
			reason: readReason(data),
			details: data,
		},
	);
}
