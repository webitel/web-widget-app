import { MessageUploadError } from '@webitel/chat-web-sdk';
import { describe, expect, it } from 'vitest';
import { toRequestError, WidgetError } from './errors';
import { WidgetErrorCode } from './types';

const uploadFailure = (status?: number) =>
	new MessageUploadError({
		isAxiosError: true,
		...(status && {
			response: {
				status,
				data: {},
			},
		}),
	});

describe('toRequestError', () => {
	it.each([
		[
			401,
			WidgetErrorCode.Auth,
		],
		[
			429,
			WidgetErrorCode.RateLimited,
		],
		[
			undefined,
			WidgetErrorCode.Network,
		],
	])('keeps the code of an upload that failed with status %s', (status, code) => {
		expect(toRequestError(uploadFailure(status))).toMatchObject({
			code,
			status,
		});
	});

	it('gives the error of a token that failed during an upload as it is', () => {
		const tokenError = new WidgetError(
			WidgetErrorCode.Captcha,
			'Failed to get captcha token',
		);

		expect(toRequestError(new MessageUploadError(tokenError))).toBe(tokenError);
	});
});
