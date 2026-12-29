import type { VariablesApi } from '../../types/client';
import type { FeatureContext } from '../types';

export function createVariablesFeature(ctx: FeatureContext): VariablesApi {
	const { sdk, session, store } = ctx;

	return {
		get: () => ({
			...session.variables,
		}),
		async set(variables) {
			session.addVariables(variables);

			const { threadId } = store.getSnapshot();
			if (threadId) {
				await sdk.threads.setVariables(threadId, {
					variables: Object.entries(variables).map(([key, value]) => ({
						key,
						value,
					})),
				});
			}
		},
	};
}
