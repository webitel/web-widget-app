import type { IChatsSocketClient, ServiceConfig } from '@webitel/chat-web-sdk';
import type { WidgetError } from '../shared/errors';
import type { ConnectionState } from '../types/client';

export interface TokenProvider {
	getToken(): Promise<string>;
	invalidate(): void;
}

export interface SocketOptions {
	baseUrl: string;
	url?: string | undefined;
	clientId: string;
	token: TokenProvider;
	serviceConfig: ServiceConfig;
	onIdentityLinked: () => void;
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
