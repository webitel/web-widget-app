import { decodeReadStates } from './read-states';
import type { ApiOptions, ThreadEndpoints } from './types';

export function createThreadsApi({
	sdk,
	session,
}: ApiOptions): ThreadEndpoints {
	return {
		async latest() {
			const response = await sdk.threads.fetchThreads({
				size: 1,
			});
			const thread = response.items?.[0];
			return {
				threadId: thread?.id,
				updatesCursor: response.updatesCursor,
				readStates: decodeReadStates(thread, session.self),
			};
		},
		async markRead(threadId, seq) {
			await sdk.messages.markRead(threadId, {
				upToSeq: String(seq),
			});
		},
		async setVariables(threadId, variables) {
			await sdk.threads.setVariables(threadId, {
				variables: Object.entries(variables).map(([key, value]) => ({
					key,
					value,
				})),
			});
		},
		async typing(threadId, params) {
			await sdk.messages.sendTyping(threadId, params);
		},
	};
}
