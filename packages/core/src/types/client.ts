import type {
	MessageRevision,
	MessageSendContactParams,
	MessageSendLocationParams,
	MessageSendParams,
	MessageUploadedFile,
} from '@webitel/chat-web-sdk';
import type { WidgetError } from '../shared/errors';
import type { AuthProvider, CaptchaOptions, IdentityAuth } from './auth';
import type { ChatState } from './chat';
import type { WidgetMessage } from './message';
import type { KeyValueStorage } from './storage';

export interface ClientOptions {
	baseUrl: string;
	// Defaults to wss://<baseUrl host>/im/ws.
	socketUrl?: string | undefined;
	channelId: string;
	auth: AuthProvider | IdentityAuth;
	captcha?: CaptchaOptions;
	storage?: KeyValueStorage;
}

export type ConnectionState =
	| 'idle'
	| 'connecting'
	| 'authenticating'
	| 'connected'
	| 'reconnecting'
	| 'disconnected';

export type Variables = Record<string, string>;

export interface UnknownEvent {
	name: string;
	payload: unknown;
}

export interface TypingMember {
	name: string | undefined;
	previewText: string | undefined;
}

export type ClientEvents = {
	connection: ConnectionState;
	message: WidgetMessage;
	typing: TypingMember[];
	unknown: UnknownEvent;
	error: WidgetError;
	reset: undefined;
};

export interface UploadProgress {
	loaded: number;
	total: number | undefined;
}

export interface UploadOptions {
	onProgress?: (progress: UploadProgress) => void;
	signal?: AbortSignal;
}

export interface FilesApi {
	// The returned file goes to send({ attachments: { type, uploaded: [file] } }).
	upload(file: File, options?: UploadOptions): Promise<MessageUploadedFile>;
}

export interface MessagesApi {
	send(params: MessageSendParams): Promise<void>;
	sendLocation(params: MessageSendLocationParams): Promise<void>;
	sendContact(params: MessageSendContactParams): Promise<void>;
	retry(id: string): Promise<void>;
	edit(id: string, text: string): Promise<void>;
	delete(id: string): Promise<void>;
	revisions(id: string): Promise<MessageRevision[]>;
	loadOlder(): Promise<void>;
	markRead(): void;
}

export interface ReactionsApi {
	set(messageId: string, emoji: string): Promise<void>;
	clear(messageId: string): Promise<void>;
}

export interface TypingApi {
	notify(previewText?: string): void;
}

export interface InteractiveApi {
	press(messageId: string, buttonId: string): Promise<void>;
}

export interface VariablesApi {
	set(variables: Variables): Promise<void>;
	get(): Variables;
}

export interface WebWidgetClient {
	readonly connectionState: ConnectionState;
	readonly messages: MessagesApi;
	readonly files: FilesApi;
	readonly variables: VariablesApi;
	readonly reactions: ReactionsApi;
	readonly typing: TypingApi;
	readonly interactive: InteractiveApi;
	connect(): Promise<void>;
	disconnect(): void;
	reset(): void;
	getSnapshot(): ChatState;
	subscribe(listener: () => void): () => void;
	on<K extends keyof ClientEvents>(
		event: K,
		handler: (payload: ClientEvents[K]) => void,
	): () => void;
}
