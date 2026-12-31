import {
	type ChatMessage,
	ChatsSocketMessage,
	createThreadTimeline,
	type ISocketMessage,
	type IThread,
	type IThreadTimeline,
	type MessageSendParams,
	type MessageUploadOptions,
	type SocketMemberAddedEventPayload,
	toChatMessage,
} from '@webitel/chat-web-sdk';
import { toRequestError, WidgetError } from '../../shared/errors';
import { WidgetErrorCode } from '../../shared/types';
import { initialChatState } from '../../store/chat';
import type { MessagesApi } from '../../types/client';
import type { FeatureContext } from '../types';
import { createMembers } from './members';
import { startThread } from './start-thread';
import { toUploadError } from './upload-error';
import {
	findCallback,
	isShown,
	type MessageView,
	pendingMessage,
	toWidgetMessage,
} from './widget-message';

export interface ChatFeature {
	messages: MessagesApi;
	react(messageId: string, emoji: string): Promise<void>;
	press(messageId: string, buttonId: string): Promise<void>;
	load(): Promise<void>;
	reset(): void;
}

export function createChatFeature(ctx: FeatureContext): ChatFeature {
	const { sdk, store, session, socket, emitter, report } = ctx;
	let thread: IThread | undefined;
	let timeline: IThreadTimeline | undefined;
	let loading: Promise<void> | undefined;
	// the guest's first message, shown until its thread exists
	let first: ChatMessage | undefined;
	let starting: Promise<void> | undefined;
	// aborted by a reset, so work started before it is dropped
	let lifetime = new AbortController();

	const view = (): MessageView => ({
		readStates: initialChatState.readStates,
		...timeline?.getSnapshot(),
		...(session.self && {
			self: session.self,
		}),
		members: members.known,
	});

	const currentMessages = (): readonly ChatMessage[] => {
		if (timeline) return timeline.getSnapshot().messages;
		if (first) {
			return [
				first,
			];
		}
		return [];
	};

	const publish = () => {
		const snapshot = timeline?.getSnapshot();
		const current = view();
		const ownReadState = current.selfMemberId
			? current.readStates[current.selfMemberId]
			: undefined;
		store.setState(() => ({
			messages: currentMessages()
				.map((message) => toWidgetMessage(current, message))
				.filter((message) => isShown(current, message)),
			threadId: thread?.id,
			members: current.members,
			selfMemberId: current.selfMemberId,
			readStates: current.readStates,
			readUpToSeq: ownReadState?.readUpToSeq ?? 0,
			hasOlder: snapshot?.hasOlder ?? false,
			loading: snapshot?.loading ?? false,
		}));
	};

	const members = createMembers(ctx, () => publish());

	const attach = async (next: IThread) => {
		timeline?.dispose();
		thread = next;
		const current = createThreadTimeline({
			thread: next,
			socket: socket.client,
			...(session.self && {
				self: session.self,
			}),
		});
		timeline = current;
		let lastError: string | undefined;
		current.subscribe(() => {
			// the timeline does not reject when history fails, it only keeps the error
			const { error } = current.getSnapshot();
			if (error && error !== lastError) report(new Error(error));
			lastError = error;
			publish();
		});
		first = undefined;
		members.remember(next.members);
		await current.load();
	};

	const createThread = async (message: ChatMessage) => {
		const { signal } = lifetime;
		first = message;
		publish();
		try {
			const started = await startThread(ctx, message, signal);
			if (!signal.aborted) await attach(started);
		} catch (error) {
			if (signal.aborted) return;
			first = {
				...message,
				status: 'failed',
			};
			publish();
			throw error;
		}
	};

	const startChat = (message: ChatMessage) => {
		const started = createThread(message).finally(() => {
			// a reset may have dropped it, and a newer start taken its place
			if (starting === started) starting = undefined;
		});
		starting = started;
		return started;
	};

	// a send with files fails with a code the guest can be told about
	const withUploadErrors = async (sending: Promise<void>) => {
		try {
			await sending;
		} catch (error) {
			throw toUploadError(toRequestError(error));
		}
	};

	const noThread = () =>
		new WidgetError(
			WidgetErrorCode.BadRequest,
			'Start the chat with a text message',
		);

	const requireTimeline = () => {
		if (timeline) return timeline;
		throw noThread();
	};

	const sendToThread = (
		current: IThreadTimeline,
		params: MessageSendParams,
		upload?: MessageUploadOptions,
	) => {
		const sending = current.send(params, upload);
		return params.attachments ? withUploadErrors(sending) : sending;
	};

	const sendFirstMessage = (
		body: string | undefined,
		params: MessageSendParams,
	) => {
		// files need a thread already
		if (!body || params.attachments) throw noThread();
		// a new first message would take the failed one's place
		if (first?.status === 'failed') {
			throw new WidgetError(
				WidgetErrorCode.BadRequest,
				'Retry or delete the first message before sending another',
			);
		}
		return startChat(pendingMessage(body));
	};

	const retryFirstMessage = (message: ChatMessage) => {
		if (starting) return starting;
		// the same sendId: the server keeps one copy if the first try got there
		return startChat({
			...message,
			status: 'sending',
		});
	};

	const retryInThread = (id: string, upload?: MessageUploadOptions) => {
		const current = requireTimeline();
		const message = findMessage(current, id);
		const retrying = current.retry(id, upload);
		return hasFiles(message) ? withUploadErrors(retrying) : retrying;
	};

	const loadThread = async () => {
		const { signal } = lifetime;
		try {
			await session.identify();
			const { items } = await sdk.threads.fetchThreads({
				size: 1,
			});
			// a first message may have started the thread meanwhile
			if (signal.aborted || timeline) return;
			const [newestThread] = items;
			if (newestThread) {
				await attach(newestThread);
			} else {
				publish();
			}
		} catch (error) {
			if (!signal.aborted) loading = undefined;
			throw error;
		}
	};

	socket.client.onMessage(ChatsSocketMessage.ThreadMessage, (payload) => {
		const message = payload as ISocketMessage;
		// the first message comes before its thread is attached
		const isFirst = first !== undefined && first.sendId === message.sendId;
		const isFromThread = message.threadId === thread?.id;
		if (isFirst || isFromThread) {
			emitter.emit('message', toWidgetMessage(view(), toChatMessage(message)));
		}
	});

	socket.client.onMessage(ChatsSocketMessage.MemberAdded, (payload) => {
		const { threadId, metadata } = payload as SocketMemberAddedEventPayload;
		if (thread && threadId === thread.id) {
			void members.joined(thread, metadata.newMemberId, lifetime.signal);
		}
	});

	return {
		messages: {
			async send(params, upload) {
				const body = params.body?.trim();
				if (!body && !params.attachments) return;
				const { signal } = lifetime;
				// later messages wait for the thread the first one starts
				if (starting) await starting.catch(() => {});
				if (signal.aborted) return;
				if (timeline) return sendToThread(timeline, params, upload);
				return sendFirstMessage(body, params);
			},
			// async: with no thread yet they reject instead of throwing
			sendLocation: async (params) => requireTimeline().sendLocation(params),
			sendContact: async (params) => requireTimeline().sendContact(params),
			async retry(id, upload) {
				if (first?.id === id) return retryFirstMessage(first);
				return retryInThread(id, upload);
			},
			edit: async (id, body) => requireTimeline().edit(id, body.trim()),
			async delete(id) {
				if (first?.id === id) {
					first = undefined;
					publish();
					return;
				}
				const current = requireTimeline();
				const message = findMessage(current, id);
				// a message the server never got is only removed here
				if (message && message.seq === undefined) {
					current.discardUnsent(id);
					return;
				}
				return current.delete(id);
			},
			revisions: (id) => sdk.messages.fetchMessageRevisions(id),
			loadOlder: async () => timeline?.loadOlder(),
			// a failed read is not shown: the next message reads the thread again
			markRead() {
				timeline?.markRead().catch(() => {});
			},
		},
		react: async (messageId, emoji) =>
			requireTimeline().react(messageId, emoji),
		async press(messageId, buttonId) {
			const current = requireTimeline();
			const message = findMessage(current, messageId);
			if (message?.interactive?.singleUse && message.interactiveAnswer) {
				throw new WidgetError(
					WidgetErrorCode.BadRequest,
					'The buttons of this message work once',
				);
			}
			const callback = findCallback(message, buttonId);
			if (!callback) {
				throw new WidgetError(
					WidgetErrorCode.BadRequest,
					'Button has no callback',
				);
			}
			return current.answerInteractive(messageId, {
				buttonCode: buttonId,
				...(callback.data && {
					callbackData: callback.data,
				}),
			});
		},
		load() {
			loading ??= loadThread();
			return loading;
		},
		reset() {
			lifetime.abort();
			lifetime = new AbortController();
			timeline?.dispose();
			timeline = undefined;
			thread = undefined;
			first = undefined;
			starting = undefined;
			loading = undefined;
			members.clear();
		},
	};
}

const hasFiles = (message: ChatMessage | undefined) =>
	Boolean(message?.documents?.length || message?.images?.length);

const findMessage = (timeline: IThreadTimeline, id: string) =>
	timeline.getSnapshot().messages.find((message) => message.id === id);
