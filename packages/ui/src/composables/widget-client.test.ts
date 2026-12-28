import type { WebWidgetClient } from '@webitel/web-widget-core';
import { describe, expect, it } from 'vitest';
import { effectScope, nextTick, shallowRef } from 'vue';
import {
	createFakeClient,
	createMessage,
	EMPTY_CHAT,
} from '../test/fake-client';
import { createWidgetClientState } from './widget-client';

describe('createWidgetClientState', () => {
	it('mirrors the chat and the connection state of the client', () => {
		const fake = createFakeClient();
		const scope = effectScope();
		const state = scope.run(() =>
			createWidgetClientState(shallowRef(fake.client)),
		);

		fake.emit('connection', 'connected');
		fake.setChat({
			...EMPTY_CHAT,
			messages: [
				createMessage(1),
			],
		});

		expect(state?.connectionState.value).toBe('connected');
		expect(state?.chat.value.messages).toHaveLength(1);
		scope.stop();
	});

	it('counts unread messages from the operator side only', () => {
		const fake = createFakeClient();
		const scope = effectScope();
		const state = scope.run(() =>
			createWidgetClientState(shallowRef(fake.client)),
		);

		fake.setChat({
			...EMPTY_CHAT,
			readUpToSeq: 1,
			messages: [
				createMessage(1),
				createMessage(2),
				createMessage(3, 'bot'),
				createMessage(4, 'client'),
			],
		});

		expect(state?.unreadCount.value).toBe(2);
		scope.stop();
	});

	it('follows a swapped client and drops the old one', async () => {
		const first = createFakeClient();
		const second = createFakeClient();
		const client = shallowRef<WebWidgetClient | null>(first.client);
		const scope = effectScope();
		const state = scope.run(() => createWidgetClientState(client));

		client.value = second.client;
		await nextTick();
		second.emit('connection', 'reconnecting');

		expect(first.subscriptionCount()).toBe(0);
		// [Claude] Its chat, its connection state and its messages.
		expect(second.subscriptionCount()).toBe(3);
		expect(state?.connectionState.value).toBe('reconnecting');
		scope.stop();
	});

	it('falls back to an idle empty chat without a client', async () => {
		const fake = createFakeClient();
		const client = shallowRef<WebWidgetClient | null>(fake.client);
		const scope = effectScope();
		const state = scope.run(() => createWidgetClientState(client));
		fake.emit('connection', 'connected');

		client.value = null;
		await nextTick();

		expect(state?.connectionState.value).toBe('idle');
		expect(state?.chat.value).toEqual(EMPTY_CHAT);
		scope.stop();
	});

	it('unsubscribes when the widget is removed', () => {
		const fake = createFakeClient();
		const scope = effectScope();
		scope.run(() => createWidgetClientState(shallowRef(fake.client)));

		scope.stop();

		expect(fake.subscriptionCount()).toBe(0);
	});
});
