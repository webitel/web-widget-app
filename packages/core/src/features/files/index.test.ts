import { describe, expect, it, vi } from 'vitest';
import { statusError, WidgetError } from '../../shared/errors';
import { WidgetErrorCode } from '../../shared/types';
import type { HttpClient } from '../../transport/types';
import { createFilesFeature } from './index';

const MEDIA_URL = 'https://example.test/im/media';

function createHttp(upload: HttpClient['upload']) {
	const request = vi.fn<HttpClient['request']>(async ({ method }) =>
		method === 'POST'
			? {
					uploadId: 'upload-1',
				}
			: undefined,
	);
	return {
		request,
		upload: vi.fn(upload),
	};
}

const file = new File(
	[
		'hello',
	],
	'hello.txt',
	{
		type: 'text/plain',
	},
);

describe('files.upload', () => {
	it('opens a session, puts the file and returns it for sending', async () => {
		const http = createHttp(async ({ onProgress }) => {
			onProgress?.({
				loaded: 5,
				total: 5,
			});
			return {
				fileId: '42',
				name: 'hello.txt',
				mimeType: 'text/plain',
				size: 5,
			};
		});
		const onProgress = vi.fn();

		const uploaded = await createFilesFeature(http, MEDIA_URL).upload(file, {
			onProgress,
		});

		expect(uploaded).toEqual({
			id: '42',
			fileName: 'hello.txt',
			mimeType: 'text/plain',
			sizeBytes: '5',
		});
		expect(http.request).toHaveBeenCalledWith({
			method: 'POST',
			path: MEDIA_URL,
			body: {
				name: 'hello.txt',
			},
		});
		expect(http.upload).toHaveBeenCalledWith(
			expect.objectContaining({
				method: 'PUT',
				path: MEDIA_URL,
				query: {
					uploadId: 'upload-1',
				},
				body: file,
			}),
		);
		expect(onProgress).toHaveBeenCalledWith({
			loaded: 5,
			total: 5,
		});
	});

	it('ends the session when the upload is canceled', async () => {
		const controller = new AbortController();
		const http = createHttp(async () => {
			controller.abort();
			throw controller.signal.reason;
		});

		await expect(
			createFilesFeature(http, MEDIA_URL).upload(file, {
				signal: controller.signal,
			}),
		).rejects.toMatchObject({
			name: 'AbortError',
		});
		expect(http.request).toHaveBeenLastCalledWith({
			method: 'DELETE',
			path: MEDIA_URL,
			query: {
				uploadId: 'upload-1',
			},
		});
	});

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
	])('turns status %i into %s', async (status, code) => {
		const http = createHttp(async () => {
			throw statusError(status, {}, WidgetErrorCode.UploadFailed);
		});

		const error = await createFilesFeature(http, MEDIA_URL)
			.upload(file)
			.catch((cause: unknown) => cause);

		expect(error).toBeInstanceOf(WidgetError);
		expect(error).toMatchObject({
			code,
			status,
		});
	});
});
