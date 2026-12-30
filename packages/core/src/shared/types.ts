export type Handler<T> = (payload: T) => void;

export interface Emitter<Events extends Record<string, unknown>> {
	on<K extends keyof Events>(event: K, handler: Handler<Events[K]>): () => void;
	emit<K extends keyof Events>(event: K, payload: Events[K]): void;
}

export const ConnectionState = {
	Idle: 'idle',
	Connecting: 'connecting',
	Authenticating: 'authenticating',
	Connected: 'connected',
	Reconnecting: 'reconnecting',
	Disconnected: 'disconnected',
} as const;

export type ConnectionState =
	(typeof ConnectionState)[keyof typeof ConnectionState];

export const WidgetErrorCode = {
	Network: 'network',
	Auth: 'auth',
	Captcha: 'captcha',
	BadRequest: 'badRequest',
	Forbidden: 'forbidden',
	NotFound: 'notFound',
	ForbiddenFile: 'forbiddenFile',
	FileTooLarge: 'fileTooLarge',
	UploadFailed: 'uploadFailed',
	RateLimited: 'rateLimited',
	Server: 'server',
	Unknown: 'unknown',
} as const;

export type WidgetErrorCode =
	(typeof WidgetErrorCode)[keyof typeof WidgetErrorCode];

export interface WidgetErrorOptions {
	status?: number;
	reason?: string | undefined;
	details?: unknown;
	cause?: unknown;
}

export type StorageBackend = Pick<
	Storage,
	'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>;

export interface CreateStorageOptions {
	prefix?: string;
	backend?: StorageBackend | null;
}
