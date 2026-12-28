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

// what the response interceptor reads of a failed request
interface FailedRequest {
	config?: {
		retried?: boolean;
	};
	response?: {
		status?: number;
	};
}

// A 401 for a request not repeated yet: the token expired meanwhile.
function isFirstUnauthorized({ config, response }: FailedRequest): boolean {
	return response?.status === 401 && config !== undefined && !config.retried;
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
		if (!isFirstUnauthorized(error)) {
			// as it is: the sdk reads the failure of a send from it; the client
			// turns it into a WidgetError for the app
			throw error;
		}
		// the same request once more, with a new token
		options.token.invalidate();
		error.config.retried = true;
		return axios(error.config);
	});

	return {
		config,
		account: createAccountService(config),
		messages: createMessagesService(config),
		threads: createThreadsService(config),
	};
}
