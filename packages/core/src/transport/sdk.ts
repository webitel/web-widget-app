import {
	createAccountService,
	createMessagesService,
	createServiceConfig,
	createThreadsService,
	type ServiceConfig,
} from '@webitel/chat-web-sdk';
import type { TokenProvider } from './types';

export interface SdkOptions {
	baseUrl: string;
	mediaUrl: string;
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
		mediaUrl: options.mediaUrl,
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
		// as it is: the sdk reads the failure of a send from it; the client
		// turns it into a WidgetError for the app
		throw error;
	});

	return {
		config,
		account: createAccountService(config),
		messages: createMessagesService(config),
		threads: createThreadsService(config),
	};
}
