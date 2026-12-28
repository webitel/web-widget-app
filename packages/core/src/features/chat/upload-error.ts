import { WidgetError } from '../../shared/errors';
import { WidgetErrorCode } from '../../shared/types';

// A failed upload to the media endpoint gets a code the guest can be told about.
export function toUploadError(error: unknown): unknown {
	// a cancel, a network error or a failed token is passed on as it is
	if (!(error instanceof WidgetError) || error.status === undefined) {
		return error;
	}

	const code = uploadErrorCode(error.status);
	if (code === undefined) {
		return error;
	}

	return new WidgetError(code, error.message, {
		status: error.status,
		reason: error.reason,
		details: error.details,
		cause: error,
	});
}

function uploadErrorCode(status: number): WidgetErrorCode | undefined {
	switch (status) {
		case 413: // bigger than the domain's size limit
			return WidgetErrorCode.FileTooLarge;
		case 422: // a file type the domain's file policy does not allow
		case 403: // blocked by the antivirus check
			return WidgetErrorCode.ForbiddenFile;
		case 401: // auth keeps its own code
		case 429: // so does the rate limit
			return undefined;
		default:
			return WidgetErrorCode.UploadFailed;
	}
}
