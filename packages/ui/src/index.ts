import {
	countUnread,
	type TypingMember,
	type WebWidgetClient,
	WidgetError,
	type WidgetMessage,
} from '@webitel/web-widget-core';

type UploadOptions = NonNullable<
	Parameters<WebWidgetClient['messages']['send']>[1]
>;

type UploadResult = 'sent' | 'canceled' | 'failed';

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
	<div id="upload" hidden><span></span> <button type="button">✕</button></div>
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
	#uploading: AbortController | undefined;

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
			root
				.querySelector('#upload button')
				?.addEventListener('click', () => this.#uploading?.abort());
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

	// The files are sent as one message.
	async #sendFiles(files: File[]) {
		const client = this.#client;
		if (!client) return;

		const replyTo = this.#replyTo;
		const allImages = files.every((file) => file.type.startsWith('image/'));
		const result = await this.#uploadWithTray((upload) =>
			client.messages.send(
				{
					attachments: {
						type: allImages ? 'images' : 'documents',
						files,
					},
					...this.#takeReply(),
				},
				upload,
			),
		);
		// a canceled message is removed, so its reply is picked again
		if (result === 'canceled' && replyTo && !this.#replyTo) {
			this.#replyTo = replyTo;
			this.#render();
		}
	}

	// While files upload, the tray above the input shows the progress and a
	// cancel button.
	async #uploadWithTray(
		run: (upload: UploadOptions) => Promise<void>,
	): Promise<UploadResult> {
		const controller = new AbortController();
		this.#uploading = controller;
		this.#showTray('Uploading 0%');

		try {
			await run({
				signal: controller.signal,
				onProgress: ({ loaded, total }) => {
					const percent = total ? Math.round((loaded / total) * 100) : 0;
					this.#showTray(`Uploading ${percent}%`);
				},
			});
			this.#hideTray();
			return 'sent';
		} catch (error) {
			if (controller.signal.aborted) {
				this.#hideTray();
				return 'canceled';
			}
			if (error instanceof WidgetError) {
				this.#showTray(`Upload failed: ${error.code}`);
			} else {
				this.#showTray('Upload failed');
			}
			return 'failed';
		} finally {
			this.#uploading = undefined;
		}
	}

	#showTray(text: string) {
		const tray = this.shadowRoot?.querySelector<HTMLElement>('#upload');
		const label = tray?.querySelector('span');
		if (!tray || !label) return;
		label.textContent = text;
		tray.hidden = false;
	}

	#hideTray() {
		const tray = this.shadowRoot?.querySelector<HTMLElement>('#upload');
		if (tray) tray.hidden = true;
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
				action('Retry', async () => {
					if (filesOf(message).length === 0) {
						return client.messages.retry(message.id);
					}
					await this.#uploadWithTray((upload) =>
						client.messages.retry(message.id, upload),
					);
				}),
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

// The demo shows every message as one line of text.
function describe(message: WidgetMessage): string {
	if (message.location) {
		return describeLocation(message.location);
	}
	if (message.contact) {
		return describeContact(message.contact);
	}

	const parts: string[] = [];
	if (message.body) {
		parts.push(message.body);
	}
	for (const file of filesOf(message)) {
		parts.push(`📎 ${file.name ?? 'file'}`);
	}
	return parts.join(' ');
}

function describeLocation(
	location: NonNullable<WidgetMessage['location']>,
): string {
	if (location.name) {
		return `📍 ${location.name}`;
	}
	return `📍 ${location.latitude}, ${location.longitude}`;
}

function describeContact(
	contact: NonNullable<WidgetMessage['contact']>,
): string {
	const details: string[] = [];
	if (contact.name) details.push(contact.name);
	if (contact.phone) details.push(contact.phone);
	if (contact.email) details.push(contact.email);
	return `👤 ${details.join(' · ')}`;
}

// Images are sent and stored as documents. Only a message that is still being
// sent has its images in `images`, so `documents` is read first.
function filesOf(message: WidgetMessage): Array<{
	name?: string | undefined;
}> {
	if (message.documents?.length) {
		return [
			...message.documents,
		];
	}
	if (message.images?.length) {
		return [
			...message.images,
		];
	}
	return [];
}

export function defineWebitelChat(tagName: string = WEBITEL_CHAT_TAG): void {
	if (!customElements.get(tagName)) {
		customElements.define(tagName, class extends WebitelChatElement {});
	}
}
