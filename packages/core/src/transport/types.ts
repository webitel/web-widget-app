import type { IChatsSocketClient, ServiceConfig } from '@webitel/chat-web-sdk';
import type { WidgetError } from '../shared/errors';
import type { CaptchaOptions } from '../types/auth';
import type { ConnectionState, UploadProgress } from '../types/client';

export interface TokenProvider {
	getToken(): Promise<string>;
	invalidate(): void;
}

export interface SocketOptions {
	baseUrl: string;
	url?: string | undefined;
	token: TokenProvider;
	serviceConfig: ServiceConfig;
	onUnknown: (name: string, payload: unknown) => void;
	onStateChange: (state: ConnectionState) => void;
	onError: (error: WidgetError) => void;
}

export interface Socket {
	client: IChatsSocketClient;
	connect(): Promise<void>;
	disconnect(): void;
	restart(): void;
}

export interface UploadRequest {
	method: 'POST' | 'PUT';
	url: string;
	body: FormData | Blob;
	headers: Record<string, string>;
	signal?: AbortSignal | undefined;
	onProgress?: ((progress: UploadProgress) => void) | undefined;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type Query = Record<string, string | number | boolean | undefined>;

export interface HttpRequest {
	method?: HttpMethod;
	path: string;
	query?: Query;
	body?: unknown;
	signal?: AbortSignal | undefined;
	anonymous?: boolean;
	captcha?: boolean;
}

export interface HttpUploadRequest {
	method?: 'POST' | 'PUT';
	path: string;
	query?: Query;
	body: FormData | Blob;
	signal?: AbortSignal | undefined;
	onProgress?: ((progress: UploadProgress) => void) | undefined;
}

export interface HttpClientOptions {
	baseUrl: string;
	clientId: string;
	deviceId: () => string;
	token: TokenProvider;
	captcha?: CaptchaOptions;
	tokenHeader?: string;
}

export interface HttpClient {
	request(request: HttpRequest): Promise<unknown>;
	upload(request: HttpUploadRequest): Promise<unknown>;
}
