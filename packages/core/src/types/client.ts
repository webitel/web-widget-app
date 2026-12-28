import type {
	MessageRevision,
	MessageSendContactParams,
	MessageSendLocationParams,
	MessageSendParams,
	MessageUploadOptions,
} from '@webitel/chat-web-sdk';
import type { WidgetError } from '../shared/errors';
import type { ConnectionState } from '../shared/types';
import type { AuthProvider, CaptchaOptions, IdentityAuth } from './auth';
import type { ChatState } from './chat';
import type { WidgetMessage } from './message';
import type { KeyValueStorage } from './storage';

export interface ClientOptions {
	baseUrl: string;
	// Defaults to wss://<baseUrl host>/im/ws.
	socketUrl?: string | undefined;
	// Where files are uploaded. Defaults to /im/media at the baseUrl host.
	mediaUrl?: string | undefined;
	channelId: string;
	auth: AuthProvider | IdentityAuth;
	captcha?: CaptchaOptions;
	storage?: KeyValueStorage;
}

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

export interface MessagesApi {
	// upload: progress and cancel of the files given in attachments.files
	send(params: MessageSendParams, upload?: MessageUploadOptions): Promise<void>;
	sendLocation(params: MessageSendLocationParams): Promise<void>;
	sendContact(params: MessageSendContactParams): Promise<void>;
	retry(id: string, upload?: MessageUploadOptions): Promise<void>;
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
	readonly variables: VariablesApi;
	readonly reactions: ReactionsApi;
	readonly typing: TypingApi;
	readonly interactive: InteractiveApi;
	connect(): Promise<void>;
	disconnect(): void;
	// The site's customer logged in: their token (a JWT from the site's identity
	// provider) replaces the guest's, and the guest's chat becomes theirs. The
	// widget can't refresh this token: call login again with a fresh one before
	// it expires, and on every page load. After an auth error, call login and
	// then connect. Another customer's token loads that customer's chat.
	login(token: string): Promise<void>;
	// For good: also stops following the other tabs. A new client takes its place.
	destroy(): void;
	reset(): void;
	getSnapshot(): ChatState;
	subscribe(listener: () => void): () => void;
	on<K extends keyof ClientEvents>(
		event: K,
		handler: (payload: ClientEvents[K]) => void,
	): () => void;
}
