import type { ThreadTimelineSelf } from '@webitel/chat-web-sdk';
import type { Variables } from '../types/client';
import type { Session } from './types';

export function createSession(
	whoAmI: () => Promise<ThreadTimelineSelf | undefined>,
): Session {
	let self: ThreadTimelineSelf | undefined;
	let variables: Variables = {};

	return {
		get self() {
			return self;
		},
		get variables() {
			return variables;
		},
		async identify() {
			self = await whoAmI();
		},
		addVariables(next) {
			variables = {
				...variables,
				...next,
			};
		},
		reset() {
			self = undefined;
			variables = {};
		},
	};
}
