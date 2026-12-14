import {
	type ChatMessage,
	ChatsSocketMessage,
	createThreadTimeline,
	type ISocketMessage,
	type IThread,
	type IThreadMember,
	type IThreadTimeline,
	type MessageSendParams,
	type SocketMemberAddedEventPayload,
	toChatMessage,
} from '@webitel/chat-web-sdk';
import { toWidgetError, WidgetError } from '../../shared/errors';
import { WidgetErrorCode } from '../../shared/types';
import type { FilesApi, MessagesApi } from '../../types/client';
import type { FeatureContext } from '../types';
import { startThread } from './start-thread';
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

export function createChatFeature(
	ctx: FeatureContext,
	files: FilesApi,
): ChatFeature {
	const { sdk, store, session, socket, emitter, report } = ctx;
	let thread: IThread | undefined;
	let timeline: IThreadTimeline | undefined;
	let loading: Promise<void> | undefined;
	// the guest's first message, shown until its thread exists
	let first: ChatMessage | undefined;
	let starting: Promise<void> | undefined;
	let reading: Promise<void> | undefined;
	// every member seen, so one who left is still named
	const members = new Map<string, IThreadMember>();

	const view = (): MessageView => ({
		readStates: {},
		...timeline?.getSnapshot(),
		...(session.self && {
			self: session.self,
		}),
		members,
	});

	const publish = () => {
		const snapshot = timeline?.getSnapshot();
		const current = view();
		const messages =
			snapshot?.messages ??
			(first
				? [
						first,
					]
				: []);
		const selfMember = snapshot?.selfMemberId;
		store.setState(() => ({
			messages: messages
				.map((message) => toWidgetMessage(current, message))
				.filter((message) => isShown(current, message)),
			threadId: thread?.id,
			readUpToSeq:
				(selfMember && snapshot.readStates[selfMember]?.readUpToSeq) || 0,
			hasOlder: snapshot?.hasOlder ?? false,
			loading: snapshot?.loading ?? false,
		}));
	};

	const remember = (next: readonly IThreadMember[]) => {
		for (const member of next) members.set(member.id, member);
		publish();
	};

	const attach = async (next: IThread) => {
		thread = next;
		timeline = createThreadTimeline({
			thread: next,
			socket: socket.client,
			...(session.self && {
				self: session.self,
			}),
		});
		timeline.subscribe(publish);
		first = undefined;
		remember(next.members);
		await timeline.load();
	};

	const sendFirst = async (message: ChatMessage) => {
		first = message;
		publish();
		try {
			await attach(await startThread(ctx, message));
		} catch (error) {
			first = {
				...message,
				status: 'failed',
			};
			publish();
			throw toWidgetError(error);
		}
	};

	const requireTimeline = () => {
		if (timeline) return timeline;
		throw new WidgetError(
			WidgetErrorCode.BadRequest,
			'Start the chat with a text message',
		);
	};

	// Files given to send are uploaded here first, and the message is sent
	// with the uploaded files instead.
	async function uploadAttachedFiles(
		params: MessageSendParams,
	): Promise<MessageSendParams> {
		const attachments = params.attachments;
		if (!attachments?.files) {
			return params;
		}

		let fileList: readonly File[];
		if (attachments.files instanceof File) {
			fileList = [
				attachments.files,
			];
		} else {
			fileList = attachments.files;
		}

		const uploaded = await Promise.all(
			fileList.map((file) => files.upload(file)),
		);

		return {
			...params,
			attachments: {
				type: attachments.type,
				uploaded,
			},
		};
	}

	socket.client.onMessage(ChatsSocketMessage.ThreadMessage, (payload) => {
		const message = payload as ISocketMessage;
		// the first message comes before its thread is attached
		const isFirst = !thread && !!first && first.sendId === message.sendId;
		if (!isFirst && message.threadId !== thread?.id) return;
		emitter.emit('message', toWidgetMessage(view(), toChatMessage(message)));
	});

	const onMembersChange = (payload: unknown) => {
		const { threadId } = payload as SocketMemberAddedEventPayload;
		if (!thread || threadId !== thread.id) return;
		sdk.threads
			.fetchThread(threadId)
			.then(({ members }) => remember(members))
			.catch(report);
	};
	socket.client.onMessage(ChatsSocketMessage.MemberAdded, onMembersChange);
	socket.client.onMessage(ChatsSocketMessage.MemberLeft, onMembersChange);

	return {
		messages: {
			async send(params) {
				const body = params.body?.trim();
				if (!body && !params.attachments) return;
				// later messages wait for the thread the first one starts
				if (starting) await starting.catch(() => {});
				if (timeline) {
					const ready = await uploadAttachedFiles(params);
					return timeline.send(ready);
				}
				if (!body || params.attachments) requireTimeline();
				starting = sendFirst(pendingMessage(body ?? '')).finally(() => {
					starting = undefined;
				});
				return starting;
			},
			sendLocation: (params) => requireTimeline().sendLocation(params),
			sendContact: (params) => requireTimeline().sendContact(params),
			async retry(id) {
				if (first?.id === id) return sendFirst(pendingMessage(first.body));
				return requireTimeline().retry(id);
			},
			edit: (id, body) => requireTimeline().edit(id, body.trim()),
			async delete(id) {
				if (first?.id === id) {
					first = undefined;
					publish();
					return;
				}
				const current = requireTimeline();
				const message = current
					.getSnapshot()
					.messages.find((item) => item.id === id);
				// a message the server never got is only removed here
				if (message && message.seq === undefined) {
					current.discardUnsent(id);
					return;
				}
				return current.delete(id);
			},
			revisions: (id) => sdk.messages.fetchMessageRevisions(id),
			loadOlder: async () => timeline?.loadOlder(),
			// the server fails a read it already has: only a newer message is marked,
			// and a failed read is not shown but tried again with the next message
			markRead() {
				if (!timeline || reading || !hasUnread(timeline)) return;
				reading = timeline
					.markRead()
					.catch(() => {})
					.finally(() => {
						reading = undefined;
					});
			},
		},
		react: (messageId, emoji) => requireTimeline().react(messageId, emoji),
		async press(messageId, buttonId) {
			const current = requireTimeline();
			const message = current
				.getSnapshot()
				.messages.find(({ id }) => id === messageId);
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
			loading ??= (async () => {
				await session.identify();
				const { items } = await sdk.threads.fetchThreads({
					size: 1,
				});
				if (items[0]) await attach(items[0]);
				else publish();
			})().catch((error: unknown) => {
				loading = undefined;
				throw error;
			});
			return loading;
		},
		reset() {
			timeline?.dispose();
			timeline = undefined;
			thread = undefined;
			first = undefined;
			loading = undefined;
			reading = undefined;
			members.clear();
		},
	};
}

function hasUnread(timeline: IThreadTimeline): boolean {
	const { messages, readStates, selfMemberId } = timeline.getSnapshot();
	const readUpTo = (selfMemberId && readStates[selfMemberId]?.readUpToSeq) || 0;
	return messages.some(({ seq }) => seq !== undefined && seq > readUpTo);
}
