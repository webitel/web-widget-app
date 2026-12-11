import {
	countUnread,
	type TypingMember,
	type WebWidgetClient,
	type WidgetMessage,
} from '@webitel/web-widget-core';

export const WEBITEL_CHAT_TAG = 'webitel-chat';

const template = `
	<style>
		:host { display: block; max-width: 360px; font: 14px sans-serif; border: 1px solid #ccc; }
		header, form { display: flex; gap: 8px; padding: 8px; }
		header { justify-content: space-between; border-bottom: 1px solid #ccc; }
		ul { list-style: none; margin: 0; padding: 8px; height: 320px; overflow: auto; }
		li { margin: 4px 0; }
		li.self { text-align: right; }
		li.system { text-align: center; color: #888; }
		small, blockquote { color: #888; }
		blockquote { margin: 0; padding-left: 6px; border-left: 2px solid #ccc; }
		li button { font-size: 11px; }
		input { flex: 1; }
	</style>
	<header><span id="state"></span><span id="typing"></span><span id="unread"></span></header>
	<button id="older" hidden>Load older</button>
	<ul></ul>
	<div id="reply" hidden></div>
	<div id="upload" hidden></div>
	<form>
		<input placeholder="Message" />
		<button>Send</button>
		<button type="button" id="location">📍</button>
		<button type="button" id="contact">👤</button>
		<button type="button" id="attach">📎</button>
		<input type="file" id="file" multiple hidden />
	</form>
`;

export class WebitelChatElement extends HTMLElement {
	#client: WebWidgetClient | null = null;
	#cleanup: Array<() => void> = [];
	#replyTo: WidgetMessage | undefined;

	set client(client: WebWidgetClient | null) {
		this.#unbind();
		this.#client = client;
		if (client) {
			this.#cleanup = [
				client.subscribe(() => this.#render()),
				client.on('connection', () => this.#render()),
				client.on('typing', (members) => this.#showTyping(members)),
			];
		}
		this.#render();
	}

	get client(): WebWidgetClient | null {
		return this.#client;
	}

	connectedCallback(): void {
		if (!this.shadowRoot) {
			const root = this.attachShadow({
				mode: 'open',
			});
			root.innerHTML = template;
			root
				.querySelector('form')
				?.addEventListener('submit', (event) => this.#send(event));
			root
				.querySelector('#older')
				?.addEventListener('click', () => this.#client?.messages.loadOlder());
			root
				.querySelector('input')
				?.addEventListener('input', () => this.#client?.typing.notify());
			root
				.querySelector('#location')
				?.addEventListener('click', () => this.#sendLocation());
			root
				.querySelector('#contact')
				?.addEventListener('click', () => this.#sendContact());
			const file = root.querySelector<HTMLInputElement>('#file');
			root
				.querySelector('#attach')
				?.addEventListener('click', () => file?.click());
			file?.addEventListener('change', () => {
				if (file.files?.length)
					void this.#sendFiles([
						...file.files,
					]);
				file.value = '';
			});
			root.querySelector('#reply')?.addEventListener('click', () => {
				this.#replyTo = undefined;
				this.#render();
			});
		}
		this.#render();
	}

	disconnectedCallback(): void {
		this.#unbind();
	}

	#unbind() {
		for (const cleanup of this.#cleanup) cleanup();
		this.#cleanup = [];
	}

	#send(event: SubmitEvent) {
		event.preventDefault();
		const input = this.shadowRoot?.querySelector('input');
		if (!input || !this.#client) return;
		this.#client.messages
			.send({
				body: input.value,
				...this.#takeReply(),
			})
			.catch(() => {});
		input.value = '';
	}

	// files go up first, with progress and cancel in the tray, then one message
	async #sendFiles(files: File[]) {
		const client = this.#client;
		const tray = this.shadowRoot?.querySelector<HTMLElement>('#upload');
		if (!client || !tray) return;
		const controller = new AbortController();
		const progress = new Map(
			files.map((file) => [
				file,
				0,
			]),
		);
		const show = (text: string) => {
			tray.hidden = false;
			tray.textContent = text;
			const cancel = document.createElement('button');
			cancel.textContent = '✕';
			cancel.addEventListener('click', () => controller.abort());
			tray.append(' ', cancel);
		};
		const showProgress = () =>
			show(
				[
					...progress,
				]
					.map(([file, percent]) => `${file.name} ${percent}%`)
					.join(', '),
			);
		showProgress();
		try {
			const uploaded = await Promise.all(
				files.map((file) =>
					client.files.upload(file, {
						signal: controller.signal,
						onProgress: ({ loaded, total }) => {
							progress.set(
								file,
								total ? Math.round((loaded / total) * 100) : 0,
							);
							showProgress();
						},
					}),
				),
			);
			tray.hidden = true;
			const images = files.every(({ type }) => type.startsWith('image/'));
			await client.messages.send({
				attachments: {
					type: images ? 'images' : 'documents',
					uploaded,
				},
				...this.#takeReply(),
			});
		} catch (error) {
			if (controller.signal.aborted) tray.hidden = true;
			else
				show(
					`Upload failed: ${
						(
							error as {
								code?: string;
							}
						).code ?? error
					}`,
				);
		}
	}

	#sendLocation() {
		navigator.geolocation.getCurrentPosition(({ coords }) => {
			this.#client?.messages
				.sendLocation({
					latitude: coords.latitude,
					longitude: coords.longitude,
					...this.#takeReply(),
				})
				.catch(() => {});
		});
	}

	#sendContact() {
		const name = prompt('Name');
		const phone = prompt('Phone');
		if (!name && !phone) return;
		this.#client?.messages
			.sendContact({
				...(name && {
					name,
				}),
				...(phone && {
					phoneNumber: phone,
				}),
				...this.#takeReply(),
			})
			.catch(() => {});
	}

	#takeReply() {
		const id = this.#replyTo?.id;
		this.#replyTo = undefined;
		this.#render();
		return id
			? {
					replyToMessageId: id,
				}
			: {};
	}

	#showTyping(members: TypingMember[]) {
		const typing = this.shadowRoot?.querySelector('#typing');
		if (!typing) return;
		typing.textContent = members.length
			? `${members.map(({ name }) => name ?? 'Operator').join(', ')} is typing…`
			: '';
	}

	#render() {
		const root = this.shadowRoot;
		const client = this.#client;
		if (!root) return;

		const state = root.querySelector('#state');
		if (state) state.textContent = client?.connectionState ?? 'no client';
		if (!client) return;

		const snapshot = client.getSnapshot();
		const unread = root.querySelector('#unread');
		if (unread) unread.textContent = `unread: ${countUnread(snapshot)}`;

		const older = root.querySelector<HTMLButtonElement>('#older');
		if (older) older.hidden = !snapshot.hasOlder;

		const reply = root.querySelector<HTMLElement>('#reply');
		if (reply) {
			reply.hidden = !this.#replyTo;
			reply.textContent = `Reply to: ${this.#replyTo?.body ?? ''} ✕`;
		}

		const list = root.querySelector('ul');
		list?.replaceChildren(
			...snapshot.messages.map((message) => this.#renderMessage(message)),
		);

		if (document.visibilityState === 'visible') client.messages.markRead();
	}

	#renderMessage(message: WidgetMessage) {
		const item = document.createElement('li');
		item.className = message.author;
		if (message.type === 'system') {
			item.textContent = describeSystem(message);
			return item;
		}

		if (message.replyTo) {
			const quote = document.createElement('blockquote');
			quote.textContent = message.replyTo.isDeleted
				? '(deleted)'
				: (message.replyTo.body ?? '');
			item.append(quote);
		}

		item.append(message.deleted ? '(deleted)' : describe(message));
		if (message.interactive && !message.deleted) {
			item.append(...this.#renderButtons(message));
		}

		const meta = document.createElement('small');
		const edited = message.editedAt ? ' · edited' : '';
		const reactions = (message.reactions ?? [])
			.map((reaction) => `${reaction.emoji}${reaction.count}`)
			.join(' ');
		meta.textContent = ` ${message.sender?.contact?.name ?? message.author} · ${message.delivery.status}${edited} ${reactions}`;
		item.append(meta);

		if (!message.deleted) item.append(...this.#renderActions(message));
		return item;
	}

	#renderButtons(message: WidgetMessage) {
		const client = this.#client;
		const rows = [
			...(message.interactive?.markup?.rows ?? []),
			...(message.interactive?.listReply?.sections ?? []),
		];
		return rows.map(({ buttons = [] }) => {
			const line = document.createElement('div');
			for (const { id = '', label = '', url, request } of buttons) {
				const button = document.createElement('button');
				button.type = 'button';
				button.textContent =
					message.interactiveAnswer?.buttonCode === id ? `✓ ${label}` : label;
				button.addEventListener('click', () => {
					if (url?.url) window.open(url.url, '_blank');
					else if (request) {
						if (request.action === 'location') this.#sendLocation();
						if (request.action === 'contact') this.#sendContact();
					} else client?.interactive.press(message.id, id).catch(() => {});
				});
				line.append(button);
			}
			return line;
		});
	}

	#renderActions(message: WidgetMessage) {
		const client = this.#client;
		if (!client) return [];

		const action = (label: string, run: () => Promise<void> | void) => {
			const button = document.createElement('button');
			button.textContent = label;
			button.addEventListener('click', () => {
				Promise.resolve(run()).catch(() => {});
			});
			return button;
		};

		if (message.delivery.status === 'failed') {
			return [
				action('Retry', () => client.messages.retry(message.id)),
				action('Delete', () => client.messages.delete(message.id)),
			];
		}

		const liked = (message.reactions ?? []).some(
			(reaction) => reaction.emoji === '👍' && reaction.reactedByMe,
		);
		const actions = [
			action('Reply', () => {
				this.#replyTo = message;
				this.#render();
			}),
			action(liked ? 'Unlike' : '👍', () =>
				liked
					? client.reactions.clear(message.id)
					: client.reactions.set(message.id, '👍'),
			),
		];
		if (message.editedAt) {
			actions.push(
				action('History', async () => {
					const revisions = await client.messages.revisions(message.id);
					alert(
						revisions
							.map(
								({ version, action, body }) => `${version}. ${action}: ${body}`,
							)
							.join('\n'),
					);
				}),
			);
		}
		if (message.author === 'self' && message.type === 'text') {
			actions.push(
				action('Edit', () => {
					const text = prompt('Edit message', message.body);
					return text ? client.messages.edit(message.id, text) : undefined;
				}),
			);
		}
		if (message.author === 'self') {
			actions.push(action('Delete', () => client.messages.delete(message.id)));
		}
		return actions;
	}
}

function describeSystem({ memberChange, body }: WidgetMessage): string {
	if (!memberChange) return body;
	const name = memberChange.member.name ?? 'Operator';
	switch (memberChange.type) {
		case 'member_added':
			return `${name} joined the chat`;
		case 'member_removed':
			return `${name} left the chat`;
		case 'transferred':
			return `${memberChange.from.name ?? 'Operator'} transferred the chat to ${name}`;
	}
}

function describe(message: WidgetMessage): string {
	const { location, contact } = message;
	if (location) {
		return `📍 ${location.name ?? `${location.latitude}, ${location.longitude}`}`;
	}
	if (contact) {
		return `👤 ${[
			contact.name,
			contact.phone,
			contact.email,
		]
			.filter(Boolean)
			.join(' · ')}`;
	}
	// images are stored as documents; a sending image is shown from images
	const files = (message.documents ?? message.images ?? []).map(
		({ name }) => `📎 ${name ?? 'file'}`,
	);
	return [
		message.body,
		...files,
	]
		.filter(Boolean)
		.join(' ');
}

export function defineWebitelChat(tagName: string = WEBITEL_CHAT_TAG): void {
	if (!customElements.get(tagName)) {
		customElements.define(tagName, class extends WebitelChatElement {});
	}
}
