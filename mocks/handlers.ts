import {
	delay,
	HttpResponse,
	http,
	type RequestHandler,
	type WebSocketHandler,
	ws,
} from 'msw';

export const MOCK_BASE_URL = 'https://fake.webitel.local';

const THREAD_ID = 'thread-1';

let tokens = 0;
let customerToken: string | undefined;
const linkedGuestTokens = new Set<string>();

const client = {
	id: 'member-client',
	contact: {
		id: 'contact-client',
		sub: 'client-1',
		iss: 'widget',
		name: 'You',
	},
};

const operator = {
	id: 'member-operator',
	contact: {
		id: 'contact-operator',
		sub: 'operator-1',
		iss: 'webitel',
		name: 'Operator Anna',
	},
};

type Peer = typeof client;

interface TokenBody {
	identity?: {
		sub: string;
		iss: string;
		name?: string;
	};
	refresh_token?: string;
}

interface SendTextBody {
	body: string;
	send_id?: string;
	reply_to_message_id?: string;
}

interface LocationBody {
	latitude: number;
	longitude: number;
	name?: string;
	address?: string;
	send_id?: string;
	reply_to_message_id?: string;
}

interface ContactBody {
	name?: string;
	phone_number?: string;
	email?: string;
	send_id?: string;
	reply_to_message_id?: string;
}

interface DocumentBody {
	body?: string;
	documents: Array<{
		id: string;
		file_name?: string;
		mime_type?: string;
		size_bytes?: string;
	}>;
	send_id?: string;
	reply_to_message_id?: string;
}

interface EditBody {
	body: string;
}

interface DeleteBody {
	ids: string[];
}

interface ReactionBody {
	emoji: string;
}

interface CallbackBody {
	button_code: string;
	callback_data?: string;
}

interface UpdatesBody {
	cursor?: string;
}

interface MockRevision {
	version: number;
	action: string;
	body: string;
	changed_at: string;
	changed_by: Peer;
}

interface MockContent {
	type: 'text' | 'location' | 'contact' | 'document' | 'system';
	body: string;
	documents?: Array<{
		id: string;
		file_id: string;
		name: string | undefined;
		mime: string | undefined;
		size: string | undefined;
		url: string | undefined;
	}>;
	location?: Omit<LocationBody, 'send_id' | 'reply_to_message_id'>;
	contact?: {
		name?: string | undefined;
		phone?: string | undefined;
		email?: string | undefined;
	};
	interactive?: object;
	system?: {
		type: string;
		metadata?: object;
	};
}

interface MockQuote {
	message_id: string;
	body?: string;
	sender: Peer;
	is_deleted?: boolean;
}

interface MockMessage extends MockContent {
	id: string;
	send_id: string | undefined;
	thread_id: string;
	seq: number;
	created_at: number;
	sender: Peer;
	version: number;
	edited_at?: number;
	deleted?: boolean;
	reply_to: MockQuote | undefined;
	revisions: MockRevision[];
	reacted_metadata?: {
		button_code: string;
		callback_data: string | undefined;
	};
}

const messages: Array<{
	cursor: number;
	message: MockMessage;
}> = [];

const quoteOf = (message: MockMessage): MockQuote =>
	message.deleted
		? {
				message_id: message.id,
				sender: message.sender,
				is_deleted: true,
			}
		: {
				message_id: message.id,
				body: message.body,
				sender: message.sender,
			};

// Like the real history: no version, edits counted in revision_count, quotes follow the quoted message.
const historyMessage = ({ version, revisions, ...message }: MockMessage) => {
	const quoted = message.reply_to && findMessage(message.reply_to.message_id);
	return {
		...message,
		reply_to: quoted ? quoteOf(quoted) : message.reply_to,
		revision_count: version - 1,
	};
};
let threadExists = false;
// who is in the thread now: the guest joins with the first message
const threadMembers = new Set<Peer>();
let seq = 0;
let cursor = 0;

// /im/media: an open upload keeps the file name until its bytes come,
// a stored file keeps a blob url the message shows
const fileNameByUploadId = new Map<string, string>();
const urlByFileId = new Map<string, string>();
let lastFileId = 0;

// the operator's delayed answers, dropped on reset
const timers = new Set<ReturnType<typeof setTimeout>>();
const later = (callback: () => void, ms: number) => {
	const timer = setTimeout(() => {
		timers.delete(timer);
		callback();
	}, ms);
	timers.add(timer);
};

const im = ws.link(`${MOCK_BASE_URL.replace(/^http/, 'ws')}/im/ws`);

const envelope = (payload: object) =>
	JSON.stringify({
		id: crypto.randomUUID(),
		created_at: Date.now(),
		payload,
	});

const broadcast = (payload: object) => im.broadcast(envelope(payload));

const mockThread = () => ({
	id: THREAD_ID,
	members: [
		...threadMembers,
	],
});

const findMessage = (id: string) =>
	messages.find((item) => item.message.id === id)?.message;

const revise = (message: MockMessage, action: string, by: Peer) => {
	message.revisions.push({
		version: message.revisions.length + 1,
		action: `MESSAGE_REVISION_ACTION_${action}`,
		body: message.body,
		changed_at: String(Date.now()),
		changed_by: by,
	});
};

const addMessage = (
	sender: Peer,
	content: MockContent | string,
	sendId?: string,
	replyToId?: string,
) => {
	const quoted = replyToId ? findMessage(replyToId) : undefined;
	seq += 1;
	cursor += 1;
	const message: MockMessage = {
		// in the order of time, as the server's ids: the sdk sorts by them
		id: `message-${String(seq).padStart(6, '0')}`,
		send_id: sendId,
		thread_id: THREAD_ID,
		seq,
		created_at: Date.now(),
		...(typeof content === 'string'
			? {
					type: 'text',
					body: content,
				}
			: content),
		sender,
		version: 1,
		reply_to: quoted && quoteOf(quoted),
		revisions: [],
	};
	revise(message, 'CREATED', sender);
	messages.push({
		cursor,
		message,
	});
	broadcast({
		message_event: {
			...message,
			updates_cursor: String(cursor),
		},
	});
	return message;
};

const replyTo = (message: MockMessage) => {
	later(() => {
		broadcast({
			message_status_event: {
				thread_id: THREAD_ID,
				status: 'read',
				member: operator,
				up_to_seq: message.seq,
			},
		});
	}, 600);
	later(() => {
		broadcast({
			typing_event: {
				thread_id: THREAD_ID,
				timeout_ms: 2000,
				from: operator,
			},
		});
	}, 800);
	later(
		() => addMessage(operator, `Echo: ${message.body || message.type}`),
		2000,
	);
};

const sent = async (
	content: MockContent | string,
	sendId: string | undefined,
	replyToId: string | undefined,
) => {
	await delay(150);
	if (!threadExists) {
		threadExists = true;
		memberJoined(client);
		later(operatorJoins, 300);
	}
	const message = addMessage(client, content, sendId, replyToId);
	replyTo(message);
	return HttpResponse.json({
		id: message.id,
		to: {
			thread_id: THREAD_ID,
		},
	});
};

const memberJoined = (peer: Peer) => {
	threadMembers.add(peer);
	cursor += 1;
	broadcast({
		member_added_event: {
			thread_id: THREAD_ID,
			contact_id: peer.contact.id,
			metadata: {
				thread_id: THREAD_ID,
				new_member_contact_id: peer.contact.id,
				new_member_id: peer.id,
			},
			updates_cursor: String(cursor),
			action: 'joined',
		},
	});
};

const memberLeft = (peer: Peer) => {
	threadMembers.delete(peer);
	cursor += 1;
	broadcast({
		member_left_event: {
			thread_id: THREAD_ID,
			contact_id: peer.contact.id,
			metadata: {
				thread_id: THREAD_ID,
				removed_member_contact_id: peer.contact.id,
				removed_member_id: peer.id,
			},
			updates_cursor: String(cursor),
			action: 'left',
		},
	});
};

// Back to a guest with no thread yet, for tests that each start fresh.
export function resetMockServer(): void {
	for (const timer of timers) clearTimeout(timer);
	timers.clear();
	messages.length = 0;
	tokens = 0;
	customerToken = undefined;
	linkedGuestTokens.clear();
	client.contact.name = 'You';
	threadExists = false;
	threadMembers.clear();
	seq = 0;
	cursor = 0;
	fileNameByUploadId.clear();
	urlByFileId.clear();
}

export function operatorJoins(): void {
	memberJoined(operator);
}

export function operatorLeaves(): void {
	memberLeft(operator);
}

export function operatorSays(text: string): void {
	threadExists = true;
	addMessage(operator, text);
}

export function operatorAsks({
	singleUse = false,
}: {
	singleUse?: boolean;
} = {}): void {
	threadExists = true;
	addMessage(operator, {
		type: 'text',
		body: 'Was it helpful?',
		interactive: {
			...(singleUse && {
				single_use: true,
			}),
			markup: {
				rows: [
					{
						buttons: [
							{
								id: 'yes',
								label: 'Yes',
								callback: {
									data: 'helpful:yes',
								},
							},
							{
								id: 'no',
								label: 'No',
								callback: {
									data: 'helpful:no',
								},
							},
						],
					},
					{
						buttons: [
							{
								id: 'site',
								label: 'Open site',
								url: {
									url: 'https://webitel.com',
								},
							},
							{
								id: 'location',
								label: 'Share location',
								request: {
									action: 'location',
								},
							},
						],
					},
				],
			},
		},
	});
}

export function dropConnection(): void {
	for (const connection of im.clients) {
		connection.close(3000, 'dropped');
	}
}

const socketHandler: WebSocketHandler = im.addEventListener(
	'connection',
	({ client: connection }) => {
		connection.addEventListener('message', (event) => {
			const frame = JSON.parse(String(event.data));
			const access = frame['x-webitel-access'];
			if (!access) return;
			const refused =
				linkedGuestTokens.has(access) ||
				(access === customerToken && !frame['x-webitel-client']);
			if (refused) {
				connection.send(
					envelope({
						disconnected_event: {
							code: 401,
							reason: '401_unauthorized',
							status: 'UNAUTHORIZED',
						},
					}),
				);
				connection.close(1008, 'unauthorized');
				return;
			}
			connection.send(
				envelope({
					connected_event: {
						ok: true,
						updates_cursor: String(cursor),
					},
				}),
			);
		});
	},
);

const linkGuest = (customer: string, guestToken: string) => {
	customerToken = customer;
	linkedGuestTokens.add(guestToken);
	client.contact.name = 'Customer';
	if (threadExists) {
		addMessage(client, {
			type: 'system',
			body: 'Anonymous user logged in as Customer',
			system: {
				type: 'identity_linked',
			},
		});
	}
	for (const connection of im.clients) {
		connection.send(
			envelope({
				disconnected_event: {
					code: 401,
					reason: 'identity_linked',
					status: 'IDENTITY_LINKED',
				},
			}),
		);
		connection.close(4001, 'identity linked');
	}
};

export const handlers: Array<RequestHandler | WebSocketHandler> = [
	socketHandler,

	http.post<
		never,
		{
			guest_access_token?: string;
		}
	>(`${MOCK_BASE_URL}/v1/account/link`, async ({ request }) => {
		const customer = request.headers.get('X-Webitel-Access');
		const { guest_access_token: guestToken } = await request.json();
		await delay(100);
		const known =
			guestToken?.startsWith('mock-access-') &&
			!linkedGuestTokens.has(guestToken);
		if (
			!customer ||
			!guestToken ||
			!known ||
			!request.headers.get('X-Webitel-Client')
		) {
			return HttpResponse.json(
				{
					code: 401,
					detail: 'cannot link this guest',
				},
				{
					status: 401,
				},
			);
		}
		linkGuest(customer, guestToken);
		return HttpResponse.json({
			source: {
				contact_id: 'contact-guest',
			},
			target: {
				contact_id: client.contact.id,
			},
		});
	}),

	http.post<never, TokenBody>(
		`${MOCK_BASE_URL}/v1/auth/token`,
		async ({ request }) => {
			const { identity } = await request.json();
			await delay(100);
			if (identity) {
				client.contact.sub = identity.sub;
				client.contact.iss = identity.iss;
			}
			tokens += 1;
			return HttpResponse.json({
				contact: client.contact,
				token: {
					access_token: `mock-access-${tokens}`,
					refresh_token: `mock-refresh-${tokens}`,
					expires_in: 3600,
					token_type: 'bearer',
				},
			});
		},
	),

	http.get(`${MOCK_BASE_URL}/v1/auth/token`, async () => {
		await delay(150);
		return HttpResponse.json({
			contact: client.contact,
		});
	}),

	http.get(`${MOCK_BASE_URL}/v1/threads`, async () => {
		await delay(150);
		return HttpResponse.json({
			items: threadExists
				? [
						mockThread(),
					]
				: [],
			updates_cursor: String(cursor),
		});
	}),

	http.get(`${MOCK_BASE_URL}/v1/threads/:threadId`, async () => {
		await delay(100);
		return HttpResponse.json(mockThread());
	}),

	http.get(`${MOCK_BASE_URL}/v1/:threadId/messages`, async () => {
		await delay(150);
		return HttpResponse.json({
			items: messages.map((item) => historyMessage(item.message)).reverse(),
			updates_cursor: String(cursor),
		});
	}),

	http.post<never, SendTextBody>(
		`${MOCK_BASE_URL}/v1/messages/text`,
		async ({ request }) => {
			const { body, send_id, reply_to_message_id } = await request.json();
			return sent(body, send_id, reply_to_message_id);
		},
	),

	http.post<never, LocationBody>(
		`${MOCK_BASE_URL}/v1/messages/location`,
		async ({ request }) => {
			const { send_id, reply_to_message_id, ...location } =
				await request.json();
			return sent(
				{
					type: 'location',
					body: '',
					location,
				},
				send_id,
				reply_to_message_id,
			);
		},
	),

	http.post<never, ContactBody>(
		`${MOCK_BASE_URL}/v1/messages/contact`,
		async ({ request }) => {
			const { send_id, reply_to_message_id, name, phone_number, email } =
				await request.json();
			return sent(
				{
					type: 'contact',
					body: '',
					contact: {
						name,
						phone: phone_number,
						email,
					},
				},
				send_id,
				reply_to_message_id,
			);
		},
	),

	http.post<never, DocumentBody>(
		`${MOCK_BASE_URL}/v1/messages/document`,
		async ({ request }) => {
			const { body, documents, send_id, reply_to_message_id } =
				await request.json();
			return sent(
				{
					type: 'document',
					body: body ?? '',
					documents: documents.map((document) => ({
						id: document.id,
						file_id: document.id,
						name: document.file_name,
						mime: document.mime_type,
						size: document.size_bytes,
						url: urlByFileId.get(document.id),
					})),
				},
				send_id,
				reply_to_message_id,
			);
		},
	),

	http.post<
		never,
		{
			name: string;
		}
	>(`${MOCK_BASE_URL}/im/media`, async ({ request }) => {
		const { name } = await request.json();
		const uploadId = crypto.randomUUID();
		fileNameByUploadId.set(uploadId, name);
		return HttpResponse.json({
			uploadId,
		});
	}),

	http.put(`${MOCK_BASE_URL}/im/media`, async ({ request }) => {
		const uploadId = new URL(request.url).searchParams.get('uploadId') ?? '';
		const name = fileNameByUploadId.get(uploadId);
		if (name === undefined) {
			return new HttpResponse(null, {
				status: 404,
			});
		}
		fileNameByUploadId.delete(uploadId);

		const file = await request.blob();
		await delay(300);
		lastFileId += 1;
		const fileId = String(lastFileId);
		urlByFileId.set(fileId, URL.createObjectURL(file));
		return HttpResponse.json({
			fileId,
			name,
			mimeType: file.type || 'application/octet-stream',
			size: file.size,
		});
	}),

	http.delete(`${MOCK_BASE_URL}/im/media`, ({ request }) => {
		fileNameByUploadId.delete(
			new URL(request.url).searchParams.get('uploadId') ?? '',
		);
		return new HttpResponse(null, {
			status: 204,
		});
	}),

	http.get<{
		id: string;
	}>(`${MOCK_BASE_URL}/v1/messages/:id/revisions`, ({ params }) =>
		HttpResponse.json({
			items: findMessage(params.id)?.revisions ?? [],
		}),
	),

	http.post<never, UpdatesBody>(
		`${MOCK_BASE_URL}/v1/updates`,
		async ({ request }) => {
			const { cursor: since } = await request.json();
			await delay(150);
			return HttpResponse.json({
				cursor: String(cursor),
				threads: [
					{
						thread_id: THREAD_ID,
						messages: messages
							.filter((item) => item.cursor > Number(since ?? 0))
							.map((item) => historyMessage(item.message)),
					},
				],
			});
		},
	),

	http.patch<
		{
			id: string;
		},
		EditBody
	>(`${MOCK_BASE_URL}/v1/messages/:id`, async ({ params, request }) => {
		const { body } = await request.json();
		const message = findMessage(params.id);
		if (!message)
			return new HttpResponse(null, {
				status: 404,
			});
		message.body = body;
		message.version += 1;
		message.edited_at = Date.now();
		revise(message, 'EDITED', message.sender);
		broadcast({
			message_edited_event: {
				id: message.id,
				thread_id: THREAD_ID,
				body,
				version: message.version,
				edited_at: message.edited_at,
			},
		});
		return HttpResponse.json({
			id: message.id,
			version: message.version,
			edited_at: String(message.edited_at),
		});
	}),

	http.post<never, DeleteBody>(
		`${MOCK_BASE_URL}/v1/messages/delete`,
		async ({ request }) => {
			const { ids } = await request.json();
			const deletedAt = Date.now();
			const skipped = ids.flatMap((id) =>
				findMessage(id)?.deleted
					? [
							{
								id,
								reason: 'REASON_ALREADY_DELETED',
							},
						]
					: [],
			);
			const deleted = ids.flatMap((id) => {
				const message = findMessage(id);
				if (!message || message.deleted) return [];
				revise(message, 'DELETED', message.sender);
				message.body = '';
				delete message.location;
				delete message.contact;
				message.deleted = true;
				broadcast({
					message_deleted_event: {
						id,
						thread_id: THREAD_ID,
						deleted_at: deletedAt,
					},
				});
				return [
					id,
				];
			});
			if (!deleted.length)
				return HttpResponse.json({
					skipped,
				});
			return HttpResponse.json({
				deleted_ids: deleted,
				deleted_at: String(deletedAt),
				skipped: skipped.length ? skipped : undefined,
			});
		},
	),

	http.post<
		{
			id: string;
		},
		ReactionBody
	>(
		`${MOCK_BASE_URL}/v1/messages/:id/reaction`,
		async ({ params, request }) => {
			const { emoji } = await request.json();
			broadcast({
				message_reaction_event: {
					message_id: params.id,
					thread_id: THREAD_ID,
					reactions: emoji
						? [
								{
									emoji,
									count: 1,
									reacted_by_me: true,
								},
							]
						: [],
				},
			});
			return HttpResponse.json({});
		},
	),

	http.post<
		{
			id: string;
		},
		CallbackBody
	>(
		`${MOCK_BASE_URL}/v1/messages/interactive/:id/callback`,
		async ({ params, request }) => {
			const { button_code, callback_data } = await request.json();
			const message = findMessage(params.id);
			if (message) {
				message.reacted_metadata = {
					button_code,
					callback_data,
				};
			}
			later(() => addMessage(operator, `You pressed ${button_code}`), 500);
			return HttpResponse.json({
				in_reply_to: params.id,
				button_code,
				callback_data,
				reacted_at: String(Date.now()),
			});
		},
	),

	http.post(`${MOCK_BASE_URL}/v1/threads/:threadId/typing`, () =>
		HttpResponse.json({}),
	),

	http.post(`${MOCK_BASE_URL}/v1/threads/:threadId/variables`, () =>
		HttpResponse.json({}),
	),

	http.post(`${MOCK_BASE_URL}/v1/threads/:threadId/read`, () =>
		HttpResponse.json({}),
	),
];
