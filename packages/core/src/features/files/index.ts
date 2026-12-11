import type { MessageUploadedFile } from '@webitel/chat-web-sdk';
import { WidgetError } from '../../shared/errors';
import { readNumber, readString } from '../../shared/read';
import { WidgetErrorCode } from '../../shared/types';
import type { HttpClient } from '../../transport/types';
import type { FilesApi } from '../../types/client';

// The IM gateway's own upload, which accepts the guest's token:
// a session first, then the whole file in one PUT.
export function createFilesFeature(
	http: HttpClient,
	mediaUrl: string,
): FilesApi {
	return {
		async upload(file, { onProgress, signal } = {}) {
			const session = await http.request({
				method: 'POST',
				path: mediaUrl,
				body: {
					name: file.name,
				},
				...(signal && {
					signal,
				}),
			});
			const uploadId = readString(session, 'uploadId');
			if (!uploadId) {
				throw new WidgetError(
					WidgetErrorCode.UploadFailed,
					'Upload session has no id',
					{
						details: session,
					},
				);
			}

			try {
				const stored = await http.upload({
					method: 'PUT',
					path: mediaUrl,
					query: {
						uploadId,
					},
					body: file,
					...(signal && {
						signal,
					}),
					...(onProgress && {
						onProgress,
					}),
				});
				return toUploadedFile(stored, file);
			} catch (error) {
				if (signal?.aborted) {
					http
						.request({
							method: 'DELETE',
							path: mediaUrl,
							query: {
								uploadId,
							},
						})
						.catch(() => {});
				}
				throw uploadError(error);
			}
		},
	};
}

function toUploadedFile(stored: unknown, file: File): MessageUploadedFile {
	const id = readString(stored, 'fileId');
	if (!id) {
		throw new WidgetError(
			WidgetErrorCode.UploadFailed,
			'Upload has no file id',
			{
				details: stored,
			},
		);
	}
	return {
		id,
		fileName: readString(stored, 'name') ?? file.name,
		mimeType: readString(stored, 'mimeType') ?? file.type,
		sizeBytes: String(readNumber(stored, 'size') ?? file.size),
	};
}

// 413 is the size limit, 422 the domain's file policy, 403 the antivirus
function uploadError(error: unknown): unknown {
	if (!(error instanceof WidgetError) || error.status === undefined) {
		return error;
	}
	const { status } = error;
	if (status === 401 || status === 429) return error;
	const code =
		status === 413
			? WidgetErrorCode.FileTooLarge
			: status === 403 || status === 422
				? WidgetErrorCode.ForbiddenFile
				: WidgetErrorCode.UploadFailed;
	return new WidgetError(code, error.message, {
		status,
		reason: error.reason,
		details: error.details,
		cause: error,
	});
}
