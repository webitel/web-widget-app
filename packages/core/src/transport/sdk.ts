import {
	createAccountService,
	createMessagesService,
	createServiceConfig,
	createThreadsService,
	type ServiceConfig,
} from '@webitel/chat-web-sdk';
import { statusError, WidgetError } from '../shared/errors';
import { WidgetErrorCode } from '../shared/types';
import type { TokenProvider } from './types';
import { toUploadError } from './upload-error';

export interface SdkOptions {
	baseUrl: string;
	clientId: string;
	deviceId: () => string;
	token: TokenProvider;
}

export interface Sdk {
	config: ServiceConfig;
	account: ReturnType<typeof createAccountService>;
	messages: ReturnType<typeof createMessagesService>;
	threads: ReturnType<typeof createThreadsService>;
}

interface RetriedConfig {
	retried?: boolean;
}

export function createSdk(options: SdkOptions): Sdk {
	const config = createServiceConfig({
		baseUrl: options.baseUrl,
		// files go to the IM gateway's media endpoint at the host root, because
		// it takes the guest's token
		mediaUrl: '/im/media',
		accessToken: () => options.token.getToken(),
	});
	const axios = config.axiosInstance;

	axios.interceptors.request.use((request) => {
		request.headers['X-Webitel-Client'] = options.clientId;
		request.headers['X-Webitel-Device'] = options.deviceId();
		return request;
	});

	axios.interceptors.response.use(undefined, async (error) => {
		const request = error.config as
			| (typeof error.config & RetriedConfig)
			| undefined;
		if (error.response?.status === 401 && request && !request.retried) {
			options.token.invalidate();
			request.retried = true;
			return axios(request);
		}
		const failure = toRequestError(error);
		// the timeline uploads a send's files to config.mediaUrl
		throw request?.url === config.mediaUrl ? toUploadError(failure) : failure;
	});

	return {
		config,
		account: createAccountService(config),
		messages: createMessagesService(config),
		threads: createThreadsService(config),
	};
}

interface RequestError {
	code?: string;
	config?: {
		signal?: AbortSignal;
	};
	response?: {
		status: number;
		data: unknown;
	};
}

// A failed request as a WidgetError by its status. A canceled one becomes
// the reason of the caller's signal, an AbortError like a canceled fetch.
export function toRequestError(error: unknown): unknown {
	const { code, config, response } = (error ?? {}) as RequestError;
	if (code === 'ERR_CANCELED') {
		return config?.signal?.reason ?? error;
	}
	if (!response) {
		return new WidgetError(WidgetErrorCode.Network, 'Network request failed', {
			cause: error,
		});
	}
	return statusError(response.status, response.data, WidgetErrorCode.Unknown);
}
