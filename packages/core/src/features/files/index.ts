import type { MessageUploadedFile } from '@webitel/chat-web-sdk';
import { WidgetError } from '../../shared/errors';
import { readNumber, readString } from '../../shared/read';
import { WidgetErrorCode } from '../../shared/types';
import type { HttpClient } from '../../transport/types';
import type { FilesApi, UploadOptions } from '../../types/client';

// Files go to the IM gateway's media endpoint, because it accepts the guest's
// token. An upload takes two requests:
//   1. POST {mediaUrl} with the file name opens an upload and returns its id;
//   2. PUT {mediaUrl}?uploadId=… with the file's bytes stores the file.
// A canceled upload is closed with DELETE {mediaUrl}?uploadId=….
export function createFilesFeature(
	http: HttpClient,
	mediaUrl: string,
): FilesApi {
	async function openUpload(file: File, signal: AbortSignal | undefined) {
		const response = await http.request({
			method: 'POST',
			path: mediaUrl,
			body: {
				name: file.name,
			},
			signal,
		});

		const uploadId = readString(response, 'uploadId');
		if (!uploadId) {
			throw new WidgetError(
				WidgetErrorCode.UploadFailed,
				'The server did not open an upload',
				{
					details: response,
				},
			);
		}
		return uploadId;
	}

	async function sendBytes(
		uploadId: string,
		file: File,
		options: UploadOptions,
	) {
		return http.upload({
			method: 'PUT',
			path: mediaUrl,
			query: {
				uploadId,
			},
			body: file,
			signal: options.signal,
			onProgress: options.onProgress,
		});
	}

	function closeUpload(uploadId: string) {
		http
			.request({
				method: 'DELETE',
				path: mediaUrl,
				query: {
					uploadId,
				},
			})
			.catch(() => {
				// the server drops an unfinished upload by itself later
			});
	}

	async function upload(
		file: File,
		options: UploadOptions = {},
	): Promise<MessageUploadedFile> {
		const uploadId = await openUpload(file, options.signal);

		let stored: unknown;
		try {
			stored = await sendBytes(uploadId, file, options);
		} catch (error) {
			if (options.signal?.aborted) {
				closeUpload(uploadId);
			}
			throw toUploadError(error);
		}

		return toUploadedFile(stored, file);
	}

	return {
		upload,
	};
}

// The stored file in the shape a send takes as `attachments.uploaded`.
// The server may leave out the name, type or size: then the file's own are used.
function toUploadedFile(stored: unknown, file: File): MessageUploadedFile {
	const id = readString(stored, 'fileId');
	if (!id) {
		throw new WidgetError(
			WidgetErrorCode.UploadFailed,
			'The server did not return the stored file',
			{
				details: stored,
			},
		);
	}

	const name = readString(stored, 'name') ?? file.name;
	const mimeType = readString(stored, 'mimeType') ?? file.type;
	const size = readNumber(stored, 'size') ?? file.size;

	return {
		id,
		fileName: name,
		mimeType,
		sizeBytes: String(size),
	};
}

function toUploadError(error: unknown): unknown {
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
