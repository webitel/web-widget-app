import { describe, expect, it } from 'vitest';
import { statusError, WidgetError } from '../../shared/errors';
import { WidgetErrorCode } from '../../shared/types';
import { toUploadError } from './upload-error';

describe('toUploadError', () => {
	it.each([
		[
			413,
			WidgetErrorCode.FileTooLarge,
		],
		[
			422,
			WidgetErrorCode.ForbiddenFile,
		],
		[
			403,
			WidgetErrorCode.ForbiddenFile,
		],
		[
			500,
			WidgetErrorCode.UploadFailed,
		],
	])('turns status %i into %s', (status, code) => {
		const error = toUploadError(
			statusError(status, {}, WidgetErrorCode.Unknown),
		);

		expect(error).toBeInstanceOf(WidgetError);
		expect(error).toMatchObject({
			code,
			status,
		});
	});

	it('passes a cancel on as it is', () => {
		const abort = new DOMException('Aborted', 'AbortError');

		expect(toUploadError(abort)).toBe(abort);
	});
});
