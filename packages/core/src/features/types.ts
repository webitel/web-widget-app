import type { Session } from '../session/types';
import type { Emitter } from '../shared/types';
import type { Store } from '../store/types';
import type { Sdk } from '../transport/sdk';
import type { Socket } from '../transport/types';
import type { ChatState } from '../types/chat';
import type { ClientEvents } from '../types/client';

export interface FeatureContext {
	sdk: Sdk;
	store: Store<ChatState>;
	emitter: Emitter<ClientEvents>;
	report(error: unknown): void;
	session: Session;
	socket: Pick<Socket, 'client'>;
}
