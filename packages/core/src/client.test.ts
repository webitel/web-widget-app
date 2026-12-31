import { delay, HttpResponse, http } from 'msw';
import { setupServer } from 'msw/node';
import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
} from 'vitest';
import {
	dropConnection,
	handlers,
	MOCK_BASE_URL,
	operatorAsks,
	operatorJoins,
	operatorLeaves,
	resetMockServer,
} from '../../../mocks/handlers';
import { mockJwt } from '../../../mocks/jwt';
import { createClient } from './client';
import { WidgetError } from './shared/errors';
import { WidgetErrorCode } from './shared/types';
import type { WebWidgetClient } from './types/client';
import type { KeyValueStorage } from './types/storage';

// The whole client against the same mocks as the example app: the sdk's
// requests, the socket and the media upload all go through msw.
const server = setupServer(...handlers);

interface SeenRequest {
	method: string;
	path: string;
	headers: Headers;
	body: string;
}

let seen: SeenRequest[] = [];
const clients: WebWidgetClient[] = [];

beforeAll(() => {
	server.listen({
		onUnhandledRequest: 'error',
	});
	server.events.on('request:start', async ({ request }) => {
		const url = new URL(request.url);
		const body = request.method === 'PUT' ? '' : await request.clone().text();
		seen.push({
			method: request.method,
			path: url.pathname + url.search,
			headers: request.headers,
			body,
		});
	});
});

beforeEach(() => {
	resetMockServer();
	seen = [];
});

afterEach(() => {
	for (const client of clients.splice(0)) client.disconnect();
	server.resetHandlers();
});

afterAll(() => server.close());

function createMemoryStorage(): KeyValueStorage {
	const values = new Map<string, string>();
	return {
		get: (key) => values.get(key) ?? null,
		set: (key, value) => {
			values.set(key, value);
		},
		remove: (key) => {
			values.delete(key);
		},
		clear: () => values.clear(),
	};
}

function openClient(captchaToken?: string, storage = createMemoryStorage()) {
	const client = createClient({
		baseUrl: MOCK_BASE_URL,
		channelId: 'test-channel',
		auth: {
			issuer: 'https://test.webitel.local',
		},
		storage,
		...(captchaToken && {
			captcha: {
				provider: {
					getToken: async () => captchaToken,
				},
			},
		}),
	});
	clients.push(client);
	return client;
}

const requests = (method: string, path: string) =>
	seen.filter(
		(request) => request.method === method && request.path.startsWith(path),
	);

// The mock answers these requests with an error status instead.
function answerWith(
	method: 'get' | 'post' | 'put',
	path: string,
	status: number,
	options?: {
		once?: boolean;
	},
) {
	server.use(
		http[method](
			`${MOCK_BASE_URL}${path}`,
			() =>
				new HttpResponse(null, {
					status,
				}),
			options,
		),
	);
}

async function waitFor(check: () => boolean, timeout = 3000) {
	const start = Date.now();
	while (!check()) {
		if (Date.now() - start > timeout) throw new Error('Timed out waiting');
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
}

async function startChat() {
	const client = openClient();
	await client.connect();
	await client.messages.send({
		body: 'Hello',
	});
	return client;
}

const file = (name: string, text: string, type = 'text/plain') =>
	new File(
		[
			text,
		],
		name,
		{
			type,
		},
	);

describe('client on the mocks', () => {
	it('gets a guest token with the client, device and captcha headers', async () => {
		const client = openClient('captcha-token');

		await client.connect();

		expect(client.connectionState).toBe('connected');
		const [token] = requests('POST', '/v1/auth/token');
		expect(token?.headers.get('X-Webitel-Client')).toBe('test-channel');
		expect(token?.headers.get('X-Webitel-Device')).toBeTruthy();
		expect(token?.headers.get('X-Webitel-Captcha')).toBe('captcha-token');
		expect(token?.headers.get('X-Webitel-Access')).toBeNull();
		expect(JSON.parse(token?.body ?? '{}')).toMatchObject({
			client_id: 'test-channel',
			identity: {
				iss: 'https://test.webitel.local',
				name: 'Guest',
			},
		});

		const [account] = requests('GET', '/v1/auth/token');
		expect(account?.headers.get('X-Webitel-Access')).toBe('mock-access-1');
	});

	it('starts the thread with the first message', async () => {
		const client = await startChat();

		await waitFor(() => client.getSnapshot().messages[0]?.seq !== undefined);
		expect(client.getSnapshot().threadId).toBe('thread-1');
		expect(client.getSnapshot().messages).toHaveLength(1);
	});

	it('uploads files to /im/media and sends them as one message', async () => {
		const client = await startChat();
		const progress: string[] = [];

		await client.messages.send(
			{
				body: 'Two files',
				attachments: {
					type: 'documents',
					files: [
						file('a.txt', 'aaa'),
						file('b.txt', 'bbbbb'),
					],
				},
			},
			{
				onProgress: ({ loaded, total }) => progress.push(`${loaded}/${total}`),
			},
		);

		expect(requests('POST', '/im/media')).toHaveLength(2);
		expect(requests('PUT', '/im/media?uploadId=')).toHaveLength(2);
		expect(
			requests('PUT', '/im/media')[0]?.headers.get('X-Webitel-Access'),
		).toBe('mock-access-1');
		expect(progress.at(-1)).toBe('8/8');

		const [send] = requests('POST', '/v1/messages/document');
		expect(JSON.parse(send?.body ?? '{}')).toMatchObject({
			body: 'Two files',
			documents: [
				{
					file_name: 'a.txt',
					mime_type: 'text/plain',
					size_bytes: '3',
				},
				{
					file_name: 'b.txt',
					size_bytes: '5',
				},
			],
		});

		await waitFor(() =>
			client
				.getSnapshot()
				.messages.some(
					(message) =>
						message.body === 'Two files' && message.seq !== undefined,
				),
		);
	});

	it.each([
		[
			413,
			WidgetErrorCode.FileTooLarge,
			'file_too_large',
		],
		[
			422,
			WidgetErrorCode.ForbiddenFile,
			'file_rejected',
		],
		[
			403,
			WidgetErrorCode.ForbiddenFile,
			'file_rejected',
		],
		[
			500,
			WidgetErrorCode.UploadFailed,
			'upload_failed',
		],
	])('turns an upload answered with %i into %s', async (status, code, failure) => {
		const client = await startChat();
		answerWith('put', '/im/media', status);

		const error = await client.messages
			.send({
				attachments: {
					type: 'documents',
					files: file('big.txt', 'too big'),
				},
			})
			.catch((cause: unknown) => cause);

		expect(error).toBeInstanceOf(WidgetError);
		expect(error).toMatchObject({
			code,
			status,
		});
		expect(requests('POST', '/v1/messages/document')).toHaveLength(0);
		expect(client.getSnapshot().messages.at(-1)).toMatchObject({
			status: 'failed',
			failure: {
				code: failure,
			},
		});
		expect(requests('DELETE', '/im/media')).toHaveLength(0);
	});

	it('does not blame the files when only the send after the upload fails', async () => {
		const client = await startChat();
		answerWith('post', '/v1/messages/document', 403);

		const error = await client.messages
			.send({
				attachments: {
					type: 'documents',
					files: file('a.txt', 'aaa'),
				},
			})
			.catch((cause: unknown) => cause);

		expect(requests('PUT', '/im/media')).toHaveLength(1);
		expect(error).toMatchObject({
			code: WidgetErrorCode.Forbidden,
			status: 403,
		});
	});

	it('keeps the code of a failed text send', async () => {
		const client = await startChat();
		answerWith('post', '/v1/messages/text', 500);

		const error = await client.messages
			.send({
				body: 'Second',
			})
			.catch((cause: unknown) => cause);

		expect(error).toMatchObject({
			code: WidgetErrorCode.Server,
			status: 500,
		});
	});

	it('removes a message canceled mid-upload and closes its upload', async () => {
		const client = await startChat();
		await waitFor(() => client.getSnapshot().messages[0]?.seq !== undefined);
		const controller = new AbortController();
		const abortOnPut = ({ request }: { request: Request }) => {
			if (request.method === 'PUT') setTimeout(() => controller.abort(), 50);
		};
		server.events.on('request:start', abortOnPut);

		const error = await client.messages
			.send(
				{
					body: 'Canceled',
					attachments: {
						type: 'documents',
						files: file('a.txt', 'aaa'),
					},
				},
				{
					signal: controller.signal,
				},
			)
			.catch((cause: unknown) => cause)
			.finally(() => server.events.removeListener('request:start', abortOnPut));

		expect(error).toBe(controller.signal.reason);
		expect(error).toMatchObject({
			name: 'AbortError',
		});
		expect(client.getSnapshot().messages.map(({ body }) => body)).toEqual([
			'Hello',
		]);
		await waitFor(() => requests('DELETE', '/im/media').length > 0);
		const [put] = requests('PUT', '/im/media');
		const [close] = requests('DELETE', '/im/media');
		expect(close?.path).toBe(put?.path);
		expect(close?.headers.get('X-Webitel-Access')).toBe('mock-access-1');
		expect(requests('POST', '/v1/messages/document')).toHaveLength(0);
	});

	it('removes a message canceled once its files are uploaded, without closing them', async () => {
		const client = await startChat();
		await waitFor(() => client.getSnapshot().messages[0]?.seq !== undefined);
		const controller = new AbortController();
		let putAnswered = false;
		const markPut = ({ request }: { request: Request }) => {
			if (request.method === 'PUT') putAnswered = true;
		};
		server.events.on('response:mocked', markPut);

		const error = await client.messages
			.send(
				{
					attachments: {
						type: 'documents',
						files: file('a.txt', 'aaa'),
					},
				},
				{
					signal: controller.signal,
					onProgress: ({ loaded, total }) => {
						if (putAnswered && loaded === total) controller.abort();
					},
				},
			)
			.catch((cause: unknown) => cause)
			.finally(() => server.events.removeListener('response:mocked', markPut));

		expect(error).toBe(controller.signal.reason);
		expect(client.getSnapshot().messages).toHaveLength(1);
		expect(requests('DELETE', '/im/media')).toHaveLength(0);
		expect(requests('POST', '/v1/messages/document')).toHaveLength(0);
	});

	it('uploads the files of a failed send again on retry, with progress', async () => {
		const client = await startChat();
		await waitFor(() => client.getSnapshot().messages[0]?.seq !== undefined);
		answerWith('put', '/im/media', 500, {
			once: true,
		});
		await client.messages
			.send({
				attachments: {
					type: 'documents',
					files: file('a.txt', 'aaa'),
				},
			})
			.catch(() => {});
		const failed = client.getSnapshot().messages.at(-1);
		const progress: string[] = [];

		await client.messages.retry(failed?.id ?? '', {
			onProgress: ({ loaded, total }) => progress.push(`${loaded}/${total}`),
		});

		expect(requests('PUT', '/im/media')).toHaveLength(2);
		expect(requests('POST', '/v1/messages/document')).toHaveLength(1);
		expect(progress.at(-1)).toBe('3/3');
	});

	it('reads the thread once per new message', async () => {
		const client = await startChat();
		await waitFor(() => client.getSnapshot().messages[0]?.seq !== undefined);
		// the mock operator answers in 2 seconds
		await waitFor(() => client.getSnapshot().messages.length === 2, 4000);

		client.messages.markRead();
		client.messages.markRead();
		await waitFor(
			() => requests('POST', '/v1/threads/thread-1/read').length > 0,
		);
		await new Promise((resolve) => setTimeout(resolve, 100));
		client.messages.markRead();
		await new Promise((resolve) => setTimeout(resolve, 100));

		expect(requests('POST', '/v1/threads/thread-1/read')).toHaveLength(1);
	});

	it('does not show a failed read', async () => {
		const client = await startChat();
		await waitFor(() => client.getSnapshot().messages.length === 2, 4000);
		answerWith('post', '/v1/threads/:threadId/read', 500);
		const errors: unknown[] = [];
		client.on('error', (error) => errors.push(error));

		client.messages.markRead();
		await waitFor(
			() => requests('POST', '/v1/threads/thread-1/read').length > 0,
		);
		await new Promise((resolve) => setTimeout(resolve, 100));

		expect(errors).toEqual([]);
	});

	it('gets a new token after a 401 and repeats the request', async () => {
		const client = openClient();
		answerWith('get', '/v1/threads', 401, {
			once: true,
		});

		await client.connect();

		const tokens = requests('POST', '/v1/auth/token');
		expect(tokens).toHaveLength(2);
		expect(JSON.parse(tokens[1]?.body ?? '{}')).toEqual({
			client_id: 'test-channel',
			refresh_token: 'mock-refresh-1',
		});
		const threads = requests('GET', '/v1/threads');
		expect(
			threads.map(({ headers }) => headers.get('X-Webitel-Access')),
		).toEqual([
			'mock-access-1',
			'mock-access-2',
		]);
	});

	it('reports a network error with its own code', async () => {
		const client = await startChat();
		server.use(
			http.post(`${MOCK_BASE_URL}/v1/messages/text`, () =>
				HttpResponse.error(),
			),
		);

		const error = await client.messages
			.send({
				body: 'Offline',
			})
			.catch((cause: unknown) => cause);

		expect(error).toMatchObject({
			code: WidgetErrorCode.Network,
		});
	});

	it('retries a failed first message with the same sendId', async () => {
		const client = openClient();
		await client.connect();
		answerWith('post', '/v1/messages/text', 500, {
			once: true,
		});
		await client.messages
			.send({
				body: 'First try',
			})
			.catch(() => {});
		const [failed] = client.getSnapshot().messages;

		await client.messages.retry(failed?.id ?? '');

		const sendIds = requests('POST', '/v1/messages/text')
			.map(({ body }) => JSON.parse(body))
			.filter(({ body }) => body === 'First try')
			.map(({ send_id }) => send_id);
		expect(sendIds).toHaveLength(2);
		expect(sendIds[1]).toBe(sendIds[0]);
		await waitFor(() => client.getSnapshot().threadId === 'thread-1');
	});

	it('looks a member up only when it is new', async () => {
		await startChat();
		const fetched = () =>
			requests('GET', '/v1/threads/thread-1').filter(
				({ path }) => path === '/v1/threads/thread-1',
			).length;
		const before = fetched();

		operatorJoins();
		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(fetched()).toBe(before + 1);
		operatorLeaves();
		operatorJoins();
		await new Promise((resolve) => setTimeout(resolve, 300));

		expect(fetched()).toBe(before + 1);
	});

	it('gives the members, the own member id and the read states of the thread', async () => {
		const client = openClient();
		await client.connect();
		expect(client.getSnapshot()).toMatchObject({
			members: [],
			selfMemberId: undefined,
			readStates: {},
		});

		await client.messages.send({
			body: 'Hello',
		});
		const memberIds = () => client.getSnapshot().members.map(({ id }) => id);
		await waitFor(() => memberIds().includes('member-operator'));
		expect(memberIds()).toEqual([
			'member-client',
			'member-operator',
		]);
		expect(client.getSnapshot().selfMemberId).toBe('member-client');

		const { members } = client.getSnapshot();
		// the mock operator reads the message
		await waitFor(
			() =>
				client.getSnapshot().readStates['member-operator']?.readUpToSeq === 1,
		);
		expect(client.getSnapshot().members).toBe(members);

		operatorLeaves();
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(memberIds()).toContain('member-operator');

		client.reset();
		expect(client.getSnapshot()).toMatchObject({
			members: [],
			selfMemberId: undefined,
			readStates: {},
		});
	});

	it('sends typing only once the thread exists', async () => {
		const client = openClient();
		await client.connect();

		client.typing.notify('Hel');
		expect(requests('POST', '/v1/threads/')).toHaveLength(0);

		await client.messages.send({
			body: 'Hello',
		});
		await waitFor(() => client.getSnapshot().threadId === 'thread-1');
		client.typing.notify('Hel');

		await waitFor(
			() => requests('POST', '/v1/threads/thread-1/typing').length === 1,
		);
	});

	it('reports the connection as the sdk sees it, back after a drop', async () => {
		const client = openClient();
		const states: string[] = [];
		client.on('connection', (state) => states.push(state));

		await client.connect();
		dropConnection();
		await waitFor(() => states.at(-1) === 'connected' && states.length > 3);

		expect(states.slice(0, 3)).toEqual([
			'connecting',
			'authenticating',
			'connected',
		]);
		expect(states).toContain('reconnecting');
	});

	it('presses a single-use button once', async () => {
		const client = await startChat();
		operatorAsks({
			singleUse: true,
		});
		await waitFor(() =>
			client
				.getSnapshot()
				.messages.some(({ body }) => body === 'Was it helpful?'),
		);
		const asked = client
			.getSnapshot()
			.messages.find(({ body }) => body === 'Was it helpful?');

		await client.interactive.press(asked?.id ?? '', 'yes');
		const again = await client.interactive
			.press(asked?.id ?? '', 'no')
			.catch((error: unknown) => error);

		expect(again).toMatchObject({
			code: WidgetErrorCode.BadRequest,
		});
		expect(requests('POST', '/v1/messages/interactive/')).toHaveLength(1);
	});

	it('stops following the other tabs once destroyed', async () => {
		// two tabs of the site: the tab channel is named by the channel id
		const destroyed = openClient();
		const other = openClient();
		await destroyed.connect();
		let resets = 0;
		destroyed.on('reset', () => {
			resets += 1;
		});

		destroyed.destroy();
		other.reset();
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(resets).toBe(0);
	});

	it('stays connecting while the first connect is retried', async () => {
		answerWith('post', '/v1/auth/token', 503, {
			once: true,
		});
		const client = openClient();
		const states: string[] = [];
		client.on('connection', (state) => states.push(state));

		await client.connect();

		expect(states).not.toContain('reconnecting');
		expect(states.at(-1)).toBe('connected');
	});

	it('retries the first message once when asked twice', async () => {
		const client = openClient();
		await client.connect();
		answerWith('post', '/v1/messages/text', 500, {
			once: true,
		});
		await client.messages
			.send({
				body: 'Twice',
			})
			.catch(() => {});
		const [failed] = client.getSnapshot().messages;

		await Promise.all([
			client.messages.retry(failed?.id ?? ''),
			client.messages.retry(failed?.id ?? ''),
		]);

		const sends = requests('POST', '/v1/messages/text').filter(
			({ body }) => JSON.parse(body).body === 'Twice',
		);
		expect(sends).toHaveLength(2);
	});

	it('uploads to the mediaUrl it is given', async () => {
		const client = createClient({
			baseUrl: MOCK_BASE_URL,
			mediaUrl: '/custom/media',
			channelId: 'test-channel',
			auth: {
				issuer: 'https://test.webitel.local',
			},
		});
		clients.push(client);
		await client.connect();
		await client.messages.send({
			body: 'Hello',
		});
		answerWith('post', '/custom/media', 500);

		const error = await client.messages
			.send({
				attachments: {
					type: 'documents',
					files: file('a.txt', 'aaa'),
				},
			})
			.catch((cause: unknown) => cause);

		expect(requests('POST', '/custom/media')).toHaveLength(1);
		expect(requests('POST', '/im/media')).toHaveLength(0);
		expect(error).toMatchObject({
			code: WidgetErrorCode.UploadFailed,
		});
	});

	it('gives WidgetErrors from the rest of the API too', async () => {
		const client = await startChat();
		answerWith('post', '/v1/threads/:threadId/variables', 500);

		const error = await client.variables
			.set({
				cart: '3',
			})
			.catch((cause: unknown) => cause);

		expect(error).toBeInstanceOf(WidgetError);
		expect(error).toMatchObject({
			code: WidgetErrorCode.Server,
			status: 500,
		});
	});

	it('rejects, not throws, what needs a thread before there is one', async () => {
		const client = openClient();
		await client.connect();

		const edited = client.messages.edit('m-1', 'Hi');
		const reacted = client.reactions.set('m-1', '👍');

		await expect(edited).rejects.toMatchObject({
			code: WidgetErrorCode.BadRequest,
		});
		await expect(reacted).rejects.toMatchObject({
			code: WidgetErrorCode.BadRequest,
		});
	});

	it('keeps a failed first message: another one waits until it is retried or deleted', async () => {
		const client = openClient();
		await client.connect();
		answerWith('post', '/v1/messages/text', 500, {
			once: true,
		});
		await client.messages
			.send({
				body: 'Lost?',
			})
			.catch(() => {});

		const second = await client.messages
			.send({
				body: 'Second',
			})
			.catch((error: unknown) => error);

		expect(second).toMatchObject({
			code: WidgetErrorCode.BadRequest,
		});
		expect(client.getSnapshot().messages.map(({ body }) => body)).toEqual([
			'Lost?',
		]);
	});

	it('sends at once after a reset, not after the start it dropped', async () => {
		const client = openClient();
		await client.connect();
		server.use(
			http.post(`${MOCK_BASE_URL}/v1/messages/text`, async () => {
				await delay('infinite');
				return new HttpResponse(null);
			}),
		);
		void client.messages
			.send({
				body: 'Hanging',
			})
			.catch(() => {});
		await waitFor(() => requests('POST', '/v1/messages/text').length === 1);

		client.reset();
		await client.connect();
		void client.messages
			.send({
				body: 'After reset',
			})
			.catch(() => {});

		await waitFor(() => requests('POST', '/v1/messages/text').length === 2);
	});

	it('can be reset after it was destroyed', async () => {
		const client = openClient();
		await client.connect();

		client.destroy();

		expect(() => client.reset()).not.toThrow();
	});

	it('drops the chat it was loading on a reset', async () => {
		await startChat();
		const client = openClient();
		let answer = () => {};
		const held = new Promise<void>((resolve) => {
			answer = resolve;
		});
		let asked = false;
		server.use(
			http.get(`${MOCK_BASE_URL}/v1/threads`, async () => {
				asked = true;
				await held;
				return undefined;
			}),
		);

		const connecting = client.connect();
		await waitFor(() => asked);
		client.reset();
		answer();
		await connecting;

		expect(client.connectionState).toBe('idle');
		expect(client.getSnapshot().threadId).toBeUndefined();
		expect(client.getSnapshot().messages).toEqual([]);
	});

	it('does not send a waiting message after a reset', async () => {
		const client = openClient();
		await client.connect();

		const sends = Promise.all([
			client.messages.send({
				body: 'one',
			}),
			client.messages.send({
				body: 'two',
			}),
		]);
		await waitFor(() => requests('POST', '/v1/messages/text').length > 0);
		client.reset();
		await sends;

		expect(requests('POST', '/v1/messages/text')).toHaveLength(1);
		expect(requests('POST', '/v1/auth/token')).toHaveLength(1);
		expect(client.getSnapshot().threadId).toBeUndefined();
	});

	it('follows the thread once when a message is sent while the chat loads', async () => {
		await startChat();
		const client = openClient();
		const connecting = client.connect();
		await client.messages.send({
			body: 'early',
		});
		await connecting;
		await delay(200);

		let changes = 0;
		client.subscribe(() => {
			changes += 1;
		});
		operatorAsks();
		await waitFor(
			() => client.getSnapshot().messages.at(-1)?.body === 'Was it helpful?',
		);
		await delay(50);

		expect(changes).toBe(1);
	});

	it('reports history that failed to load', async () => {
		await startChat();
		const client = openClient();
		const errors: WidgetError[] = [];
		client.on('error', (error) => errors.push(error));
		answerWith('get', '/v1/:threadId/messages', 500);

		await client.connect();

		expect(errors).toHaveLength(1);
		expect(errors[0]).toBeInstanceOf(WidgetError);
	});

	describe('login', () => {
		const JWT = 'customer-jwt';

		it('links the guest and goes on as the customer in the same thread', async () => {
			const client = await startChat();
			await waitFor(() => client.getSnapshot().messages[0]?.seq !== undefined);
			const errors: unknown[] = [];
			client.on('error', (error) => errors.push(error));

			await client.login(JWT);

			const [link] = requests('POST', '/v1/account/link');
			const [token] = requests('POST', '/v1/auth/token');
			expect(link?.headers.get('X-Webitel-Access')).toBe(JWT);
			expect(link?.headers.get('X-Webitel-Client')).toBe('test-channel');
			expect(link?.headers.get('X-Webitel-Device')).toBe(
				token?.headers.get('X-Webitel-Device'),
			);
			expect(JSON.parse(link?.body ?? '{}')).toEqual({
				guest_access_token: 'mock-access-1',
			});

			await waitFor(() => client.connectionState === 'connected');
			expect(client.getSnapshot().threadId).toBe('thread-1');
			expect(
				requests('GET', '/v1/threads').at(-1)?.headers.get('X-Webitel-Access'),
			).toBe(JWT);

			await client.messages.send({
				body: 'As the customer',
			});
			expect(
				requests('POST', '/v1/messages/text')
					.at(-1)
					?.headers.get('X-Webitel-Access'),
			).toBe(JWT);
			expect(requests('POST', '/v1/auth/token')).toHaveLength(1);
			expect(errors).toEqual([]);
		});

		it('moves another tab of the guest over to the customer', async () => {
			const storage = createMemoryStorage();
			const first = openClient(undefined, storage);
			await first.connect();
			await first.messages.send({
				body: 'Hello',
			});
			const second = openClient(undefined, storage);
			await second.connect();
			await waitFor(() => second.getSnapshot().threadId === 'thread-1');

			await first.login(JWT);

			await waitFor(
				() =>
					second.connectionState === 'connected' &&
					second.getSnapshot().threadId === 'thread-1',
			);
			await second.messages.send({
				body: 'From the other tab',
			});
			expect(
				requests('POST', '/v1/messages/text')
					.at(-1)
					?.headers.get('X-Webitel-Access'),
			).toBe(JWT);
			expect(requests('POST', '/v1/auth/token')).toHaveLength(1);
		});

		it('logs in while the chat is still loading', async () => {
			const storage = createMemoryStorage();
			const first = openClient(undefined, storage);
			await first.connect();
			await first.messages.send({
				body: 'Hello',
			});
			const second = openClient(undefined, storage);

			const connecting = second.connect();
			await second.login(JWT);
			await connecting;

			await waitFor(
				() =>
					second.connectionState === 'connected' &&
					second.getSnapshot().messages.length > 0,
			);
			expect(second.getSnapshot().threadId).toBe('thread-1');
			expect(
				second
					.getSnapshot()
					.messages.filter((message) => message.body === 'Hello'),
			).toHaveLength(1);
		});

		it('keeps the chat on a fresh token of the same customer', async () => {
			const client = await startChat();
			await client.login(mockJwt('alice', 1));
			await waitFor(() => client.connectionState === 'connected');
			const loads = requests('GET', '/v1/threads').length;

			await client.login(mockJwt('alice', 2));
			await client.messages.send({
				body: 'With the fresh token',
			});

			expect(requests('GET', '/v1/threads')).toHaveLength(loads);
			expect(client.connectionState).toBe('connected');
			expect(
				requests('POST', '/v1/messages/text')
					.at(-1)
					?.headers.get('X-Webitel-Access'),
			).toBe(mockJwt('alice', 2));
		});

		it('loads the chat on the next login when it failed to load', async () => {
			const client = await startChat();
			server.use(
				http.get(
					`${MOCK_BASE_URL}/v1/threads`,
					() =>
						new HttpResponse(null, {
							status: 500,
						}),
					{
						once: true,
					},
				),
			);
			const error = await client.login(JWT).catch((cause: unknown) => cause);
			expect(error).toMatchObject({
				code: WidgetErrorCode.Server,
			});
			expect(client.getSnapshot().messages).toEqual([]);

			await client.login(JWT);

			expect(client.getSnapshot().threadId).toBe('thread-1');
			expect(client.getSnapshot().messages.length).toBeGreaterThan(0);
			expect(requests('POST', '/v1/account/link')).toHaveLength(1);
		});

		it("loads another customer's chat", async () => {
			const client = await startChat();
			await client.login(mockJwt('alice', 1));
			await waitFor(() => client.connectionState === 'connected');
			const loads = requests('GET', '/v1/threads').length;

			await client.login(mockJwt('bob', 1));

			expect(requests('GET', '/v1/threads')).toHaveLength(loads + 1);
			expect(
				requests('GET', '/v1/threads').at(-1)?.headers.get('X-Webitel-Access'),
			).toBe(mockJwt('bob', 1));
			expect(requests('POST', '/v1/account/link')).toHaveLength(1);
		});

		it('skips the link when no guest was created yet', async () => {
			const client = openClient();

			await client.login(JWT);
			await client.connect();

			expect(requests('POST', '/v1/account/link')).toHaveLength(0);
			expect(requests('POST', '/v1/auth/token')).toHaveLength(0);
			expect(
				requests('GET', '/v1/threads')[0]?.headers.get('X-Webitel-Access'),
			).toBe(JWT);
		});

		it('only replaces the token on a second login', async () => {
			const client = await startChat();
			await client.login(JWT);

			await client.login('fresh-customer-jwt');
			await waitFor(() => client.connectionState === 'connected');
			await client.messages.send({
				body: 'With the fresh token',
			});

			expect(requests('POST', '/v1/account/link')).toHaveLength(1);
			expect(
				requests('POST', '/v1/messages/text')
					.at(-1)
					?.headers.get('X-Webitel-Access'),
			).toBe('fresh-customer-jwt');
		});

		it('stays the guest when the link fails', async () => {
			const client = await startChat();
			server.use(
				http.post(
					`${MOCK_BASE_URL}/v1/account/link`,
					() =>
						new HttpResponse(null, {
							status: 401,
						}),
				),
			);

			const error = await client.login(JWT).catch((cause: unknown) => cause);
			await client.messages.send({
				body: 'Still the guest',
			});

			expect(error).toMatchObject({
				code: WidgetErrorCode.Auth,
				status: 401,
			});
			expect(
				requests('POST', '/v1/messages/text')
					.at(-1)
					?.headers.get('X-Webitel-Access'),
			).toBe('mock-access-1');
		});
	});
});
