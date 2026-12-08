import {
	createAccountService,
	createMessagesService,
	createServiceConfig,
	createThreadsService,
	createUpdatesService,
	type IUpdatesService,
	type ServiceConfig,
} from '@webitel/chat-web-sdk';
import { statusError, WidgetError } from '../shared/errors';
import { WidgetErrorCode } from '../shared/types';
import type { TokenProvider } from './types';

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
	updates: IUpdatesService;
}

interface RetriedConfig {
	retried?: boolean;
}

export function createSdk(options: SdkOptions): Sdk {
	const config = createServiceConfig({
		baseUrl: options.baseUrl,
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
		const status: number | undefined = error.response?.status;
		if (status === 401 && request && !request.retried) {
			options.token.invalidate();
			request.retried = true;
			return axios(request);
		}
		if (status === undefined) {
			throw new WidgetError(WidgetErrorCode.Network, 'Network request failed', {
				cause: error,
			});
		}
		throw statusError(status, error.response?.data, WidgetErrorCode.Unknown);
	});

	return {
		config,
		account: createAccountService(config),
		messages: createMessagesService(config),
		threads: createThreadsService(config),
		updates: createUpdatesService(config),
	};
}
